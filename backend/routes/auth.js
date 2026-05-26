const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../database');
const { JWT_SECRET, authMiddleware } = require('../middleware/auth');

// POST /api/auth/register
router.post('/register', (req, res) => {
    const { first_name, last_name, email, phone, password, branch_id } = req.body;
    if (!first_name || !last_name || !password || (!email && !phone) || !branch_id) {
        return res.status(400).json({ message: 'ກະລຸນາກອກຂໍ້ມູນໃຫ້ຄົບ' });
    }
    if (email) {
        const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
        if (exists) return res.status(400).json({ message: 'ອີເມວນີ້ຖືກໃຊ້ແລ້ວ' });
    }
    if (phone) {
        const exists = db.prepare('SELECT id FROM users WHERE phone = ?').get(phone);
        if (exists) return res.status(400).json({ message: 'ເບີໂທນີ້ຖືກໃຊ້ແລ້ວ' });
    }
    const hashed = bcrypt.hashSync(password, 10);
    const result = db.prepare(
        `INSERT INTO users (first_name, last_name, email, phone, password, role, branch_id) VALUES (?,?,?,?,?,?,?)`
    ).run(first_name, last_name, email || null, phone || null, hashed, 'customer', branch_id || null);

    const user = db.prepare(
        `SELECT u.id, u.first_name, u.last_name, u.email, u.phone, u.role, u.branch_id, b.name as branch_name
         FROM users u LEFT JOIN branches b ON u.branch_id = b.id
         WHERE u.id = ?`
    ).get(result.lastInsertRowid);
    const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '30d' });
    res.json({ user, token });
});

// POST /api/auth/login
router.post('/login', (req, res) => {
    const { identifier, password } = req.body;
    if (!identifier || !password) return res.status(400).json({ message: 'ກະລຸນາກອກຂໍ້ມູນ' });

    const user = db.prepare(
        `SELECT u.*, b.name as branch_name FROM users u 
     LEFT JOIN branches b ON u.branch_id = b.id
     WHERE (u.email = ? OR u.phone = ?) AND u.is_active = 1`
    ).get(identifier, identifier);

    if (!user) return res.status(401).json({ message: 'ບໍ່ພົບຜູ້ໃຊ້' });
    if (!bcrypt.compareSync(password, user.password)) return res.status(401).json({ message: 'ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ' });

    const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '30d' });
    const { password: _, ...userSafe } = user;
    res.json({ user: userSafe, token });
});

// GET /api/auth/me
router.get('/me', authMiddleware, (req, res) => {
    const { password, ...user } = req.user;
    res.json(user);
});

// PUT /api/auth/profile
router.put('/profile', authMiddleware, (req, res) => {
    const { first_name, last_name, email, phone } = req.body;
    db.prepare(`UPDATE users SET first_name=?, last_name=?, email=?, phone=? WHERE id=?`)
        .run(first_name, last_name, email, phone, req.user.id);
    res.json({ message: 'ອັບເດດຂໍ້ມູນສຳເລັດ' });
});

module.exports = router;
