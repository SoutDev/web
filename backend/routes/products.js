const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const db = require('../database');
const { staffMiddleware } = require('../middleware/auth');
const { translateCategory, translateProduct } = require('../translations');

const IMAGE_TYPES = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
};
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const PRODUCT_UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'products');

const cleanBaseName = (filename = 'product') => {
    const base = path.basename(filename).replace(/\.[^/.]+$/, '');
    return base.replace(/[^a-zA-Z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'product';
};

const hasValidImageSignature = (mime, buffer) => {
    if (mime === 'image/png') return buffer.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]));
    if (mime === 'image/jpeg' || mime === 'image/jpg') return buffer[0] === 0xFF && buffer[1] === 0xD8;
    if (mime === 'image/webp') return buffer.slice(0, 4).toString() === 'RIFF' && buffer.slice(8, 12).toString() === 'WEBP';
    if (mime === 'image/gif') return ['GIF87a', 'GIF89a'].includes(buffer.slice(0, 6).toString());
    return false;
};

// GET /api/products/categories - public categories
router.get('/categories', (req, res) => {
    const categories = db.prepare('SELECT * FROM categories ORDER BY id').all();
    res.json(categories.map(translateCategory));
});

// GET /api/products - public product list
router.get('/', (req, res) => {
    const { category_id, search } = req.query;
    let sql = `
        SELECT p.*, c.name as category_name, c.icon as category_icon
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.is_active = 1
    `;
    const params = [];

    if (category_id) {
        sql += ' AND p.category_id = ?';
        params.push(category_id);
    }

    if (search) {
        sql += ' AND (p.name LIKE ? OR p.brand LIKE ? OR p.description LIKE ?)';
        const term = `%${search}%`;
        params.push(term, term, term);
    }

    sql += ' ORDER BY p.is_featured DESC, p.created_at DESC';

    const products = db.prepare(sql).all(...params);
    res.json(products.map(translateProduct));
});

// GET /api/products/:id - public product detail
router.get('/:id', (req, res) => {
    const product = db.prepare(`
        SELECT p.*, c.name as category_name, c.icon as category_icon
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.id = ? AND p.is_active = 1
    `).get(req.params.id);

    if (!product) return res.status(404).json({ message: 'ບໍ່ພົບສິນຄ້າ' });
    res.json(translateProduct(product));
});

// POST /api/products/upload-image - staff/admin only
router.post('/upload-image', staffMiddleware('products'), (req, res) => {
    const { image, filename } = req.body;
    const match = String(image || '').match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);

    if (!match) {
        return res.status(400).json({ message: 'ກະລຸນາເລືອກຟາຍຮູບພາບ' });
    }

    const mime = match[1].toLowerCase();
    const ext = IMAGE_TYPES[mime];
    if (!ext) {
        return res.status(400).json({ message: 'ຮອງຮັບສະເພາະ JPG, PNG, WEBP ຫຼື GIF' });
    }

    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) {
        return res.status(400).json({ message: 'ຂະໜາດຮູບຕ້ອງບໍ່ເກີນ 5MB' });
    }
    if (!hasValidImageSignature(mime, buffer)) {
        return res.status(400).json({ message: 'ຟາຍນີ້ບໍ່ແມ່ນຮູບພາບທີ່ຖືກຕ້ອງ' });
    }

    fs.mkdirSync(PRODUCT_UPLOAD_DIR, { recursive: true });
    const storedName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${cleanBaseName(filename)}.${ext}`;
    fs.writeFileSync(path.join(PRODUCT_UPLOAD_DIR, storedName), buffer);

    const imageUrl = `${req.protocol}://${req.get('host')}/uploads/products/${storedName}`;
    res.json({
        image_url: imageUrl,
        path: `/uploads/products/${storedName}`,
        message: 'ອັບໂຫຼດຮູບສຳເລັດ',
    });
});

// POST /api/products - staff/admin only
router.post('/', staffMiddleware('products'), (req, res) => {
    const {
        name,
        description,
        price,
        original_price,
        stock = 0,
        category_id,
        image_url,
        brand,
        specs,
        is_featured = false,
    } = req.body;

    if (!name || !price) return res.status(400).json({ message: 'ຂໍ້ມູນບໍ່ຄົບ' });

    const result = db.prepare(`
        INSERT INTO products
            (name, description, price, original_price, stock, category_id, image_url, brand, specs, is_featured)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        name,
        description || '',
        price,
        original_price || null,
        stock || 0,
        category_id || null,
        image_url || '',
        brand || '',
        specs || '{}',
        is_featured ? 1 : 0
    );

    res.json({ id: result.lastInsertRowid, message: 'ເພີ່ມສິນຄ້າສຳເລັດ' });
});

// PUT /api/products/:id - staff/admin only
router.put('/:id', staffMiddleware('products'), (req, res) => {
    const {
        name,
        description,
        price,
        original_price,
        stock = 0,
        category_id,
        image_url,
        brand,
        specs,
        is_featured = false,
        is_active = 1,
    } = req.body;

    if (!name || !price) return res.status(400).json({ message: 'ຂໍ້ມູນບໍ່ຄົບ' });
    const existing = db.prepare('SELECT specs FROM products WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ message: 'ບໍ່ພົບສິນຄ້າ' });

    db.prepare(`
        UPDATE products
        SET name = ?, description = ?, price = ?, original_price = ?, stock = ?,
            category_id = ?, image_url = ?, brand = ?, specs = ?, is_featured = ?, is_active = ?
        WHERE id = ?
    `).run(
        name,
        description || '',
        price,
        original_price || null,
        stock || 0,
        category_id || null,
        image_url || '',
        brand || '',
        specs || existing.specs || '{}',
        is_featured ? 1 : 0,
        is_active ? 1 : 0,
        req.params.id
    );

    res.json({ message: 'ອັບເດດສິນຄ້າສຳເລັດ' });
});

// DELETE /api/products/:id - staff/admin only
router.delete('/:id', staffMiddleware('products'), (req, res) => {
    db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run(req.params.id);
    res.json({ message: 'ລຶບສິນຄ້າສຳເລັດ' });
});

module.exports = router;
