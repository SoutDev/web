const jwt = require('jsonwebtoken');
const db = require('../database');
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key';

// General authentication guard
const authMiddleware = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ message: 'ກະລຸນາເຂົ້າລະບົບກ່ອນ' });

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        const user = db.prepare(
            'SELECT id, first_name, last_name, email, phone, role, branch_id, permissions, is_active FROM users WHERE id = ? AND is_active = 1'
        ).get(decoded.id);

        if (!user) return res.status(401).json({ message: 'ບໍ່ພົບຜູ້ໃຊ້' });

        req.user = user;
        next();
    } catch (err) {
        return res.status(403).json({ message: 'Token ບໍ່ຖືກຕ້ອງ ຫຼື ໝົດອາຍຸ' });
    }
};

// Staff/Admin permission guard
const staffMiddleware = (moduleName) => (req, res, next) => {
    authMiddleware(req, res, () => {
        if (req.user.role === 'admin') {
            return next();
        }
        if (req.user.role === 'employee' || req.user.role === 'staff') {
            let permissions = [];
            try {
                permissions = JSON.parse(req.user.permissions || '[]');
            } catch (_e) {}
            if (!moduleName || permissions.includes('all') || permissions.includes(moduleName)) {
                return next();
            }
        }
        return res.status(403).json({ message: 'ທ່ານບໍ່ມີສິດຈັດການສ່ວນນີ້' });
    });
};

// Admin-only guard
const adminMiddleware = (req, res, next) => {
    authMiddleware(req, res, () => {
        if (req.user.role === 'admin') return next();
        return res.status(403).json({ message: 'ສະເພາະ Admin ເທົ່ານັ້ນທີ່ມີສິດ' });
    });
};

module.exports = { JWT_SECRET, authMiddleware, staffMiddleware, adminMiddleware };
