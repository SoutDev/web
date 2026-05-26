const express = require('express');
const router = express.Router();
const db = require('../database');
const { authMiddleware, staffMiddleware } = require('../middleware/auth');
const { translateBranch, translateOrder } = require('../translations');

// ==================== CART ====================
// GET /api/cart
router.get('/cart', authMiddleware, (req, res) => {
    const items = db.prepare(
        `SELECT c.id, c.quantity, p.id as product_id, p.name, p.price, p.image_url, p.stock
     FROM carts c JOIN products p ON c.product_id = p.id
     WHERE c.user_id = ?`
    ).all(req.user.id);
    res.json(items);
});

// POST /api/cart
router.post('/cart', authMiddleware, (req, res) => {
    const { product_id, quantity = 1 } = req.body;
    const product = db.prepare('SELECT * FROM products WHERE id = ? AND is_active = 1').get(product_id);
    if (!product) return res.status(404).json({ message: 'ບໍ່ພົບສິນຄ້າ' });

    const existing = db.prepare('SELECT * FROM carts WHERE user_id = ? AND product_id = ?').get(req.user.id, product_id);
    const nextQuantity = (existing?.quantity || 0) + quantity;
    if (product.stock < nextQuantity) return res.status(400).json({ message: 'ສິນຄ້າໃນສະຕ໋ອກບໍ່ພໍ' });

    if (existing) {
        db.prepare('UPDATE carts SET quantity = quantity + ? WHERE id = ?').run(quantity, existing.id);
    } else {
        db.prepare('INSERT INTO carts (user_id, product_id, quantity) VALUES (?,?,?)').run(req.user.id, product_id, quantity);
    }
    res.json({ message: 'ເພີ່ມໃສ່ກະຕ່າແລ້ວ' });
});

// PUT /api/cart/:id
router.put('/cart/:id', authMiddleware, (req, res) => {
    const { quantity } = req.body;
    if (quantity <= 0) {
        db.prepare('DELETE FROM carts WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
        return res.json({ message: 'ລຶບອອກຈາກກະຕ່າແລ້ວ' });
    }
    db.prepare('UPDATE carts SET quantity = ? WHERE id = ? AND user_id = ?').run(quantity, req.params.id, req.user.id);
    res.json({ message: 'ອັບເດດກະຕ່າແລ້ວ' });
});

// DELETE /api/cart/:id
router.delete('/cart/:id', authMiddleware, (req, res) => {
    db.prepare('DELETE FROM carts WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
    res.json({ message: 'ລຶບອອກຈາກກະຕ່າແລ້ວ' });
});

// DELETE /api/cart - clear all
router.delete('/cart', authMiddleware, (req, res) => {
    db.prepare('DELETE FROM carts WHERE user_id = ?').run(req.user.id);
    res.json({ message: 'ລ້າງກະຕ່າແລ້ວ' });
});

// ==================== ORDERS ====================
// GET /api/orders - my orders
router.get('/orders', authMiddleware, (req, res) => {
    const orders = db.prepare(
        `SELECT o.*, ob.name as origin_name, db2.name as destination_name
     FROM orders o
     LEFT JOIN branches ob ON o.origin_branch_id = ob.id
     LEFT JOIN branches db2 ON o.destination_branch_id = db2.id
     WHERE o.user_id = ? ORDER BY o.created_at DESC`
    ).all(req.user.id);
    res.json(orders.map(translateOrder));
});

// GET /api/orders/:id
router.get('/orders/:id', authMiddleware, (req, res) => {
    const order = db.prepare(
        `SELECT o.*, ob.name as origin_name, ob.address as origin_address,
            db2.name as destination_name, db2.address as destination_address_branch
     FROM orders o
     LEFT JOIN branches ob ON o.origin_branch_id = ob.id
     LEFT JOIN branches db2 ON o.destination_branch_id = db2.id
     WHERE o.id = ? AND (o.user_id = ? OR ? IN ('admin','employee'))`
    ).get(req.params.id, req.user.id, req.user.role);
    if (!order) return res.status(404).json({ message: 'ບໍ່ພົບອໍເດີ' });

    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(req.params.id);
    res.json({...translateOrder(order), items });
});

// POST /api/orders - create order
// POST /api/orders - create order
router.post('/orders', authMiddleware, (req, res) => {
    const {
        receiver_name,
        receiver_phone,
        origin_branch_id,
        destination_branch_id,
        destination_address,
        destination_province,
        shipping_method = 'standard',
        payment_method = 'cod',
        notes,
        items = []
    } = req.body;

    if (!receiver_name || !receiver_phone) {
        return res.status(400).json({ message: 'ກະລຸນາລະບຸຊື່ ແລະ ເບີໂທຜູ້ຮັບ' });
    }
    if (!destination_branch_id) {
        return res.status(400).json({ message: 'ກະລຸນາເລືອກສາຂາປາຍທາງ' });
    }

    let cartItems = db.prepare(
        `SELECT c.*, p.price, p.name as product_name, p.stock FROM carts c 
     JOIN products p ON c.product_id = p.id WHERE c.user_id = ?`
    ).all(req.user.id);

    if (cartItems.length === 0 && Array.isArray(items) && items.length > 0) {
        cartItems = [];
        for (const item of items) {
            const quantity = Math.max(1, parseInt(item.quantity, 10) || 1);
            const product = db.prepare(
                'SELECT id as product_id, price, name as product_name, stock FROM products WHERE id = ? AND is_active = 1'
            ).get(item.product_id);

            if (!product) {
                return res.status(404).json({ message: 'ບໍ່ພົບສິນຄ້າ' });
            }
            if (product.stock < quantity) {
                return res.status(400).json({ message: `ສິນຄ້າ "${product.product_name}" ໃນສະຕ໋ອກບໍ່ພໍ` });
            }

            cartItems.push({ ...product, quantity });
        }
    }

    if (cartItems.length === 0) return res.status(400).json({ message: 'ກະຕ່າວ່າງ' });
    const outOfStock = cartItems.find(item => item.stock < item.quantity);
    if (outOfStock) {
        return res.status(400).json({ message: `ສິນຄ້າ "${outOfStock.product_name}" ໃນສະຕ໋ອກບໍ່ພໍ` });
    }

    // --- 1. Calculate totals ---
    const subtotal = cartItems.reduce((s, item) => s + (item.price * item.quantity), 0);
    const shippingFee = shipping_method === 'express' ? 50000 : 30000;
    const total = subtotal + shippingFee;

    // --- 2. Normalize branch IDs ---
    const final_origin = origin_branch_id || 1;
    const final_dest = destination_branch_id;

    const orderNum = `ORD-${Date.now()}-${Math.random().toString(36).substr(2, 5).toUpperCase()}`;

    try {
        const createOrder = db.transaction(() => {
            const orderResult = db.prepare(
                `INSERT INTO orders (user_id, order_number, subtotal, shipping_fee, total, receiver_name, receiver_phone,
                origin_branch_id, destination_branch_id, destination_address, destination_province,
                shipping_method, payment_method, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
            ).run(
                req.user.id, orderNum, subtotal, shippingFee, total, receiver_name, receiver_phone,
                final_origin, final_dest, destination_address || '', destination_province || '',
                shipping_method, payment_method, notes || ''
            );

            const orderId = orderResult.lastInsertRowid;

            cartItems.forEach(item => {
                db.prepare(`INSERT INTO order_items (order_id, product_id, product_name, price, quantity) VALUES (?,?,?,?,?)`)
                    .run(orderId, item.product_id, item.product_name, item.price, item.quantity);

                // Reduce product stock
                db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(item.quantity, item.product_id);
            });

            // Clear cart after order creation
            db.prepare('DELETE FROM carts WHERE user_id = ?').run(req.user.id);

            return orderId;
        });

        const orderId = createOrder();
        res.json({
            order_id: orderId,
            order_number: orderNum,
            total,
            payment_method,
            payment_status: 'pending',
            message: 'ສ້າງອໍເດີສຳເລັດ'
        });

    } catch (err) {
        console.error("ສັ່ງຊື້ບໍ່ໄດ້ ເພາະ:", err);
        res.status(err.statusCode || 500).json({ message: err.statusCode ? err.message : 'ເກີດຂໍ້ຜິດພາດ: ' + err.message });
    }
});

// ==================== BRANCHES ====================
router.get('/branches', (req, res) => {
    const branches = db.prepare('SELECT * FROM branches').all();
    res.json(branches.map(translateBranch));
});

// ==================== STAFF - All Orders ====================
router.get('/admin/orders', staffMiddleware('orders'), (req, res) => {
    const { status, date, page = 1 } = req.query;
    let sql = `SELECT o.*, u.first_name, u.last_name, u.phone,
             ob.name as origin_name, db2.name as destination_name
             FROM orders o
             JOIN users u ON o.user_id = u.id
             LEFT JOIN branches ob ON o.origin_branch_id = ob.id
             LEFT JOIN branches db2 ON o.destination_branch_id = db2.id WHERE 1=1`;
    const params = [];
    if (status) {
        sql += ' AND o.status = ?';
        params.push(status);
    }
    if (date) {
        sql += ' AND DATE(o.created_at) = ?';
        params.push(date);
    }
    sql += ' ORDER BY o.created_at DESC LIMIT 50 OFFSET ?';
    params.push((parseInt(page) - 1) * 50);
    const orders = db.prepare(sql).all(...params);
    res.json(orders.map(translateOrder));
});

// PUT /api/admin/orders/:id/status
router.put('/admin/orders/:id/status', staffMiddleware('orders'), (req, res) => {
    const { status } = req.body;
    const allowed = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
    if (!allowed.includes(status)) return res.status(400).json({ message: 'Status ບໍ່ຖືກຕ້ອງ' });
    db.prepare('UPDATE orders SET status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(status, req.params.id);
    res.json({ message: 'ອັບເດດສະຖານະແລ້ວ' });
});

module.exports = router;
