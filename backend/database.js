const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'shop.db'));

// Enable WAL mode for performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ==================== TABLES ====================
db.exec(`
  CREATE TABLE IF NOT EXISTS branches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    province TEXT NOT NULL,
    address TEXT,
    phone TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    email TEXT UNIQUE,
    phone TEXT UNIQUE,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'customer',
    branch_id INTEGER,
    permissions TEXT DEFAULT '[]',
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (branch_id) REFERENCES branches(id)
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    icon TEXT
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    original_price REAL,
    stock INTEGER DEFAULT 0,
    category_id INTEGER,
    image_url TEXT,
    brand TEXT,
    specs TEXT,
    is_featured INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id)
  );

  CREATE TABLE IF NOT EXISTS carts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    order_number TEXT UNIQUE NOT NULL,
    status TEXT DEFAULT 'pending',
    subtotal REAL NOT NULL,
    shipping_fee REAL DEFAULT 0,
    total REAL NOT NULL,
    receiver_name TEXT NOT NULL,
    receiver_phone TEXT NOT NULL,
    origin_branch_id INTEGER,
    destination_branch_id INTEGER,
    destination_address TEXT,
    destination_province TEXT,
    shipping_method TEXT DEFAULT 'standard',
    payment_method TEXT DEFAULT 'cod',
    payment_status TEXT DEFAULT 'pending',
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (origin_branch_id) REFERENCES branches(id),
    FOREIGN KEY (destination_branch_id) REFERENCES branches(id)
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    price REAL NOT NULL,
    quantity INTEGER NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
  );
`);

// ==================== SEED DATA ====================
const branchCount = db.prepare('SELECT COUNT(*) as count FROM branches').get();
if (branchCount.count === 0) {
    const insertBranch = db.prepare(`INSERT INTO branches (name, province, address, phone) VALUES (?, ?, ?, ?)`);
    const branches = [
        ['ສາຂານະຄອນຫຼວງ', 'ນະຄອນຫຼວງວຽງຈັນ', 'ຖະໜົນລ້ານຊ້າງ, ເຈົ້າອານຸ', '021-222-111'],
        ['ສາຂາສະຫວັນນະເຂດ', 'ສະຫວັນນະເຂດ', 'ຖະໜົນ 13 ໃຕ້', '041-333-222'],
        ['ສາຂາຫຼວງພະບາງ', 'ຫຼວງພະບາງ', 'ຖະໜົນຜ້າຂາວ', '071-444-333'],
        ['ສາຂາປາກເຊ', 'ຈຳປາສັກ', 'ຖະໜົນ 38', '031-555-444'],
        ['ສາຂາຊຽງຂວາງ', 'ຊຽງຂວາງ', 'ຕົວເມືອງຊຽງຂວາງ', '061-666-555'],
    ];
    branches.forEach(b => insertBranch.run(...b));

    const bcrypt = require('bcryptjs');
    const insertUser = db.prepare(`INSERT INTO users (first_name, last_name, email, phone, password, role, branch_id, permissions) VALUES (?,?,?,?,?,?,?,?)`);
    const adminPass = bcrypt.hashSync('admin123', 10);
    const empPass = bcrypt.hashSync('emp123', 10);
    insertUser.run('Admin', 'ລະບົບ', 'admin@shop.la', '020-9999-0001', adminPass, 'admin', 1, JSON.stringify(['all']));
    insertUser.run('ສົມໃຈ', 'ວົງ', 'somjai@shop.la', '020-9999-0002', empPass, 'employee', 1, JSON.stringify(['orders', 'products']));

    const insertCat = db.prepare(`INSERT INTO categories (name, icon) VALUES (?, ?)`);
    insertCat.run('ເຂົ້າຈີ່ & ເຂົ້າໜົມ', '🍞');
    insertCat.run('ເຄັກ & ຂອງຫວານ', '🎂');
    insertCat.run('ຂະໜົມປັງ & ພາສທ຺ຣີ', '🥐');
    insertCat.run('ເຂົ້າໜົມອົບ', '🧁');
    insertCat.run('ເຄື່ອງດື່ມ', '☕');
    insertCat.run('ຊຸດເຂົ້າໜົມ & ຂອງຂວັນ', '🎁');

    const insertProd = db.prepare(`INSERT INTO products (name, description, price, original_price, stock, category_id, image_url, brand, specs, is_featured) VALUES (?,?,?,?,?,?,?,?,?,?)`);
    const products = [
        ['ເຂົ້າຈີ່ Croissant ເນີຍ', 'ຄ຺ຣົວຊັງ ເນີຍແທ້ ອົບສົດ ກ຺ຣອບນອກ ນຸ່ມໃນ ກິ່ນຫອມ', 15000, 18000, 30, 3, null, 'ບ້ານເຂົ້າໜົມ', JSON.stringify({ weight: '80g', ingredients: 'ແປ້ງ, ເນີຍ, ໄຂ່', shelf_life: '1 ມື້', allergens: 'ກູເຕນ, ນົມ, ໄຂ່' }), 1],
        ['ເຂົ້າຈີ່ ໂຊໂກ Choco Bun', 'ເຂົ້າຈີ່ໃສ່ຊ຺ອກໂກລາດ ນຸ່ມພິເສດ ໃສ່ຜ຺ອງໂຊໂກ', 12000, 15000, 50, 1, null, 'ບ້ານເຂົ້າໜົມ', JSON.stringify({ weight: '70g', ingredients: 'ແປ້ງ, ຊ຺ອກໂກລາດ, ນ້ຳຕານ', shelf_life: '1 ມື້', allergens: 'ກູເຕນ, ນົມ' }), 1],
        ['ເຄັກ ວຽງຈັນ ສ຺ໄຕລ໌ລາວ', 'ເຄັກຊ຺ີສ ໜ຺ານ ຝ຺ຣ຺ອດດ຺ິ້ງ ຄ຺ຣີມ ຫຼາກລົດ ກິ່ນຫອມ', 85000, 100000, 15, 2, null, 'ບ້ານເຂົ້າໜົມ', JSON.stringify({ size: '6 ນິ້ວ (4-6 ຄົນ)', flavors: 'ໂຊໂກ / ວາໂລ / ສ຺ໄຕຣ໌ | ເບ຺ີຣ', shelf_life: '2 ມື້', note: 'ສັ່ງລ່ວງໜ້າ 1 ມື້' }), 1],
        ['ຂະໜົມ Macaron ຝ຺ຣັ່ງ', 'ມາການ຺ອງ ຝ຺ຣັ່ງ ຄ຺ຣີມຊ຺ີສ 6 ໂຕ/ກ຺ລ່ອງ ສີສັນສວຍງາມ', 55000, 65000, 25, 4, null, 'ບ້ານເຂົ້າໜົມ', JSON.stringify({ count: '6 ໂຕ', flavors: 'ສ຺ຕ຺ຣາວ຺ເບ຺ີຣ, ຊ຺ອກໂກ, ໝາກກ຺ຣຽມ, ລາເວ຺ນ', shelf_life: '3 ມື້', allergens: 'ໄຂ່, ໜາກ, ນົມ' }), 1],
        ['ຂະໜົມ Muffin ໝາກໄມ້', 'ມ຺ັຟຟ຺ິນ ໝາກໄມ້ ຜ຺ົສ ໃຫ່ຍຈຸໃຈ ຫຼາກລົດ', 18000, 22000, 40, 4, null, 'ບ້ານເຂົ້າໜົມ', JSON.stringify({ weight: '100g', flavors: 'ໝາກຕ຺ຣ຺ສ, ຫ຺ວ, ໂຊໂກ', shelf_life: '2 ມື້', allergens: 'ກູເຕນ, ໄຂ່, ນົມ' }), 0],
        ['ເຂົ້າຈີ່ ທໍ (Sandwich Loaf)', 'ເຂົ້າຈີ່ທໍ ໃຊ້ເຮັດ Sandwich ນຸ່ມ ໃສ່ຊ຺ີດ ໄຂ່', 25000, 30000, 20, 1, null, 'ບ້ານເຂົ້າໜົມ', JSON.stringify({ weight: '400g', slices: '12 ແຜ່ນ', shelf_life: '3 ມື້', allergens: 'ກູເຕນ, ໄຂ່, ນົມ' }), 0],
        ['Éclair ຊ຺ອກໂກລາດ', 'ເອັກລ຺ຽຣ ຊ຺ອກໂກ ໃສ່ຄ຺ຣີມ ຫ຺ວ ສູດຝ຺ຣັ່ງ', 20000, 25000, 30, 3, null, 'ບ້ານເຂົ້າໜົມ', JSON.stringify({ weight: '90g', filling: 'ຄ຺ຣີມໂຊໂກ / ໂດ / ວານ຺ີລ຺າ', shelf_life: '1 ມື້', allergens: 'ກູເຕນ, ໄຂ່, ນົມ' }), 0],
        ['ກາເຟ Latte ນົມສົດ', 'ກາເຟລາວ + ນົມສົດ ໂຟ຺ທາ ກ຺ຣ຺ອງ ເຢັນ/ຮ຺ອນ', 25000, 28000, 100, 5, null, 'ບ້ານເຂົ້າໜົມ', JSON.stringify({ size: '16oz', temp: 'ຮ຺ອນ / ເຢັນ', milk: 'ນົມສົດ / ໂອ/ອຳ / ນົມຖົ່ວ', note: 'ສາມາດຫຼຸດ/ເພີ່ມຄວາມຫວານ' }), 1],
        ['ຊຸດ ຂອງຂວັນ Happy Box', 'ກ຺ລ່ອງຂອງຂວັນ ເຂົ້າໜົມ ຮ຺ວມ 10 ຢ່າງ ຫ຺ຸ້ມ຺ຫ຺ໍ ສວຍງາມ', 150000, 180000, 10, 6, null, 'ບ້ານເຂົ້າໜົມ', JSON.stringify({ items: '10 ຊ຺ິ້ນ', include: 'ຄ຺ຣົວຊັງ, ມາການ຺ອງ, ມ຺ັຟຟ຺ິນ, ຄຸກກ຺ີ', shelf_life: '2 ມື້', note: 'ຕ຺ົກແຕ຺່ງຕາມໂອກາດ ສ຺ັ່ງລ຺່ວງໜ຺້າ' }), 1],
        ['Cinnamon Roll ໝ຺າກກ຺ານ຺ອນ', 'ຄ຺ິນນາມ຺ັນ ໂຣ຺ລ ຫ຺ວ ສ຺ໄຕລ຺໌ Nordic ນ຺ຸ່ມ ກ຺ລ຺ີງ຺ ຫ຺ວ', 22000, 28000, 25, 3, null, 'ບ້ານເຂົ້າໜົມ', JSON.stringify({ weight: '120g', topping: 'ຊ຺ີດຄ຺ຣີມ / ໝ຺າກ', shelf_life: '1 ມື້', allergens: 'ກູເຕນ, ໄຂ່, ນົມ' }), 0],
    ];
    products.forEach(p => insertProd.run(...p));

    console.log('✅ Database seeded successfully!');
}

module.exports = db;
