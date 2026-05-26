const CATEGORY_NAMES_BY_ID = {
    1: 'ເຂົ້າຈີ່ & ເຂົ້າໜົມ',
    2: 'ເຄັກ & ຂອງຫວານ',
    3: 'ຂະໜົມປັງ & ພາສທຣີ',
    4: 'ເຂົ້າໜົມອົບ',
    5: 'ເຄື່ອງດື່ມ',
    6: 'ຊຸດຂອງຂວັນ',
};

const CATEGORY_NAMES = {
    'ຄອມພິວເຕີ & ໂນດບຸກ': CATEGORY_NAMES_BY_ID[1],
    'ໂທລະສັບ & ແທັບເລັດ': CATEGORY_NAMES_BY_ID[2],
    'ອຸປະກອນເສີມ': CATEGORY_NAMES_BY_ID[3],
    'ຈໍພາບ & ທີວີ': CATEGORY_NAMES_BY_ID[4],
    'ເຄື່ອງພິມ': CATEGORY_NAMES_BY_ID[5],
    'ເຄື່ອງສຽງ': CATEGORY_NAMES_BY_ID[6],
};

const PRODUCT_DESCRIPTIONS = {};

const BRANCHES_BY_ID = {
    1: {
        name: 'ສາຂານະຄອນຫຼວງ',
        province: 'ນະຄອນຫຼວງວຽງຈັນ',
        address: 'ຖະໜົນລ້ານຊ້າງ, ເຈົ້າອານຸ',
    },
    2: {
        name: 'ສາຂາສະຫວັນນະເຂດ',
        province: 'ສະຫວັນນະເຂດ',
        address: 'ຖະໜົນ 13 ໃຕ້',
    },
    3: {
        name: 'ສາຂາຫຼວງພະບາງ',
        province: 'ຫຼວງພະບາງ',
        address: 'ຖະໜົນຜ້າຂາວ',
    },
    4: {
        name: 'ສາຂາປາກເຊ',
        province: 'ຈຳປາສັກ',
        address: 'ຖະໜົນ 38',
    },
    5: {
        name: 'ສາຂາຊຽງຂວາງ',
        province: 'ຊຽງຂວາງ',
        address: 'ຕົວເມືອງຊຽງຂວາງ',
    },
};

const BRANCH_NAMES = {
    'ສາຂານະຄອນຫຼວງ': BRANCHES_BY_ID[1].name,
    'ສາຂາສະຫວັນນະເຂດ': BRANCHES_BY_ID[2].name,
    'ສາຂາຫຼວງພະບາງ': BRANCHES_BY_ID[3].name,
    'ສາຂາປາກເຊ': BRANCHES_BY_ID[4].name,
    'ສາຂາຊຽງຂວາງ': BRANCHES_BY_ID[5].name,
};

const BRANCH_PROVINCES = {
    'ນະຄອນຫຼວງວຽງຈັນ': BRANCHES_BY_ID[1].province,
    'ສະຫວັນນະເຂດ': BRANCHES_BY_ID[2].province,
    'ຫຼວງພະບາງ': BRANCHES_BY_ID[3].province,
    'ຈຳປາສັກ': BRANCHES_BY_ID[4].province,
    'ຊຽງຂວາງ': BRANCHES_BY_ID[5].province,
};

const BRANCH_ADDRESSES = {
    'ຖະໜົນລ້ານຊ້າງ, ໂຈນ ອານຸ': BRANCHES_BY_ID[1].address,
    'ຖະໜົນ 13 ໃຕ້': BRANCHES_BY_ID[2].address,
    'ຖະໜົນຜ້າຂາວ': BRANCHES_BY_ID[3].address,
    'ຖະໜົນ 38': BRANCHES_BY_ID[4].address,
    'ຕົວເມືອງຊຽງຂວາງ': BRANCHES_BY_ID[5].address,
};

const translateCategoryName = (name, id) =>
    CATEGORY_NAMES_BY_ID[id] || CATEGORY_NAMES[name] || name;

const translateCategory = (category) => {
    if (!category) return category;
    return {
        ...category,
        name: translateCategoryName(category.name, category.id),
    };
};

const translateProduct = (product) => {
    if (!product) return product;
    return {
        ...product,
        description: PRODUCT_DESCRIPTIONS[product.name] || product.description,
        category_name: product.category_name
            ? translateCategoryName(product.category_name, product.category_id)
            : product.category_name,
    };
};

const translateBranch = (branch) => {
    if (!branch) return branch;
    const byId = BRANCHES_BY_ID[branch.id] || {};
    return {
        ...branch,
        name: byId.name || BRANCH_NAMES[branch.name] || branch.name,
        province: byId.province || BRANCH_PROVINCES[branch.province] || branch.province,
        address: byId.address || BRANCH_ADDRESSES[branch.address] || branch.address,
    };
};

const translateBranchName = (id, name) => {
    const byId = BRANCHES_BY_ID[id];
    return byId?.name || BRANCH_NAMES[name] || name;
};

const translateBranchAddress = (id, address) => {
    const byId = BRANCHES_BY_ID[id];
    return byId?.address || BRANCH_ADDRESSES[address] || address;
};

const translateOrder = (order) => {
    if (!order) return order;
    return {
        ...order,
        origin_name: order.origin_name
            ? translateBranchName(order.origin_branch_id, order.origin_name)
            : order.origin_name,
        destination_name: order.destination_name
            ? translateBranchName(order.destination_branch_id, order.destination_name)
            : order.destination_name,
        origin_address: order.origin_address
            ? translateBranchAddress(order.origin_branch_id, order.origin_address)
            : order.origin_address,
        destination_address_branch: order.destination_address_branch
            ? translateBranchAddress(order.destination_branch_id, order.destination_address_branch)
            : order.destination_address_branch,
    };
};

module.exports = {
    translateBranch,
    translateCategory,
    translateOrder,
    translateProduct,
};
