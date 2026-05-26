const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../database');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');
const { translateBranch, translateOrder, translateProduct } = require('../translations');

const parsePermissions = (permissions) => {
    if (Array.isArray(permissions)) return permissions;
    try {
        return JSON.parse(permissions || '[]');
    } catch (_e) {
        return [];
    }
};

const dashboardMiddleware = (req, res, next) => {
    authMiddleware(req, res, () => {
        if (req.user.role === 'admin' || req.user.role === 'employee' || req.user.role === 'staff') {
            return next();
        }
        return res.status(403).json({ message: 'ທ່ານບໍ່ມີສິດເຂົ້າຫຼັງບ້ານ' });
    });
};

router.get('/dashboard', dashboardMiddleware, (req, res) => {
    const today = db.prepare(`
        SELECT COUNT(*) as orders, COALESCE(SUM(total), 0) as revenue
        FROM orders
        WHERE DATE(created_at) = DATE('now', 'localtime')
    `).get();

    const month = db.prepare(`
        SELECT COUNT(*) as orders, COALESCE(SUM(total), 0) as revenue
        FROM orders
        WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now', 'localtime')
    `).get();

    const total = db.prepare(`
        SELECT COUNT(*) as orders, COALESCE(SUM(total), 0) as revenue
        FROM orders
    `).get();

    const pending = db.prepare(`
        SELECT COUNT(*) as count
        FROM orders
        WHERE status IN ('pending', 'confirmed', 'processing')
    `).get();

    const totalUsers = db.prepare(`
        SELECT COUNT(*) as count
        FROM users
        WHERE role = 'customer' AND is_active = 1
    `).get();

    const totalProducts = db.prepare(`
        SELECT COUNT(*) as count
        FROM products
        WHERE is_active = 1
    `).get();

    const ordersByStatus = db.prepare(`
        SELECT status, COUNT(*) as count
        FROM orders
        GROUP BY status
        ORDER BY count DESC
    `).all();

    const topProducts = db.prepare(`
        SELECT
            oi.product_id,
            oi.product_name as name,
            SUM(oi.quantity) as sold,
            SUM(oi.price * oi.quantity) as revenue
        FROM order_items oi
        GROUP BY oi.product_id, oi.product_name
        ORDER BY sold DESC
        LIMIT 5
    `).all();

    const lowStock = db.prepare(`
        SELECT id, name, brand, price, stock
        FROM products
        WHERE is_active = 1 AND stock <= 5
        ORDER BY stock ASC, name ASC
        LIMIT 8
    `).all();

    const recentOrders = db.prepare(`
        SELECT o.*, u.first_name, u.last_name, u.phone,
               ob.name as origin_name, db2.name as destination_name
        FROM orders o
        JOIN users u ON o.user_id = u.id
        LEFT JOIN branches ob ON o.origin_branch_id = ob.id
        LEFT JOIN branches db2 ON o.destination_branch_id = db2.id
        ORDER BY o.created_at DESC
        LIMIT 6
    `).all();

    const todayPrices = db.prepare(`
        SELECT p.*, c.name as category_name
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.is_active = 1
        ORDER BY p.is_featured DESC, p.created_at DESC, p.id DESC
        LIMIT 8
    `).all();

    res.json({
        today,
        month,
        pending_orders: pending.count,
        total,
        total_users: totalUsers.count,
        total_products: totalProducts.count,
        orders_by_status: ordersByStatus,
        top_products: topProducts,
        low_stock: lowStock.map(translateProduct),
        recent_orders: recentOrders.map(translateOrder),
        today_prices: todayPrices.map(translateProduct),
    });
});

router.get('/users', adminMiddleware, (req, res) => {
    const users = db.prepare(`
        SELECT u.id, u.first_name, u.last_name, u.email, u.phone, u.role,
               u.branch_id, u.permissions, u.is_active, u.created_at,
               b.name as branch_name, b.province as branch_province
        FROM users u
        LEFT JOIN branches b ON u.branch_id = b.id
        ORDER BY u.role ASC, u.created_at DESC
    `).all();

    res.json(users.map(user => ({
        ...user,
        branch_name: user.branch_name ? translateBranch({ id: user.branch_id, name: user.branch_name }).name : null,
        branch_province: user.branch_province ? translateBranch({ id: user.branch_id, province: user.branch_province }).province : null,
    })));
});

router.post('/users', adminMiddleware, (req, res) => {
    const {
        first_name,
        last_name,
        email,
        phone,
        password,
        role = 'employee',
        branch_id,
        permissions = [],
        is_active = true,
    } = req.body;

    if (!first_name || !last_name) {
        return res.status(400).json({ message: 'ຕ້ອງມີຊື່ ແລະ ນາມສະກຸນ' });
    }
    if (!email && !phone) {
        return res.status(400).json({ message: 'ຕ້ອງມີອີເມວ ຫຼື ເບີໂທ' });
    }

    if (email) {
        const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
        if (exists) return res.status(400).json({ message: 'ອີເມວນີ້ຖືກໃຊ້ແລ້ວ' });
    }
    if (phone) {
        const exists = db.prepare('SELECT id FROM users WHERE phone = ?').get(phone);
        if (exists) return res.status(400).json({ message: 'ເບີໂທນີ້ຖືກໃຊ້ແລ້ວ' });
    }

    const hashed = bcrypt.hashSync(password || 'shop123', 10);
    const result = db.prepare(`
        INSERT INTO users
            (first_name, last_name, email, phone, password, role, branch_id, permissions, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        first_name,
        last_name,
        email || null,
        phone || null,
        hashed,
        role,
        branch_id || null,
        JSON.stringify(parsePermissions(permissions)),
        is_active ? 1 : 0
    );

    res.json({ id: result.lastInsertRowid, message: 'ເພີ່ມຜູ້ໃຊ້ສຳເລັດ' });
});

router.put('/users/:id', adminMiddleware, (req, res) => {
    const {
        first_name,
        last_name,
        email,
        phone,
        password,
        role = 'employee',
        branch_id,
        permissions = [],
        is_active = true,
    } = req.body;

    if (!first_name || !last_name) {
        return res.status(400).json({ message: 'ຕ້ອງມີຊື່ ແລະ ນາມສະກຸນ' });
    }

    const existing = db.prepare('SELECT id, role FROM users WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ message: 'ບໍ່ພົບຜູ້ໃຊ້' });

    if (password) {
        const hashed = bcrypt.hashSync(password, 10);
        db.prepare(`
            UPDATE users
            SET first_name = ?, last_name = ?, email = ?, phone = ?, password = ?,
                role = ?, branch_id = ?, permissions = ?, is_active = ?
            WHERE id = ?
        `).run(
            first_name,
            last_name,
            email || null,
            phone || null,
            hashed,
            role,
            branch_id || null,
            JSON.stringify(parsePermissions(permissions)),
            is_active ? 1 : 0,
            req.params.id
        );
    } else {
        db.prepare(`
            UPDATE users
            SET first_name = ?, last_name = ?, email = ?, phone = ?,
                role = ?, branch_id = ?, permissions = ?, is_active = ?
            WHERE id = ?
        `).run(
            first_name,
            last_name,
            email || null,
            phone || null,
            role,
            branch_id || null,
            JSON.stringify(parsePermissions(permissions)),
            is_active ? 1 : 0,
            req.params.id
        );
    }

    res.json({ message: 'ອັບເດດຜູ້ໃຊ້ສຳເລັດ' });
});

router.delete('/users/:id', adminMiddleware, (req, res) => {
    const user = db.prepare('SELECT id, role FROM users WHERE id = ?').get(req.params.id);
    if (!user) return res.status(404).json({ message: 'ບໍ່ພົບຜູ້ໃຊ້' });
    if (user.role === 'admin') return res.status(400).json({ message: 'ບໍ່ສາມາດລຶບຜູ້ດູແລລະບົບໄດ້' });

    db.prepare('UPDATE users SET is_active = 0 WHERE id = ?').run(req.params.id);
    res.json({ message: 'ປິດໃຊ້ງານຜູ້ໃຊ້ແລ້ວ' });
});

module.exports = router;
