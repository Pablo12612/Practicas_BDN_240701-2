db = db.getSiblingDB('pivot_db');

// 7 Roles del contexto e-commerce
db.createRole({
  role: "role_superadmin",
  privileges: [{ resource: { db: "pivot_db", collection: "" }, actions: ["find", "insert", "update", "remove", "createCollection", "dropCollection", "createIndex", "viewRole", "viewUser"] }],
  roles: [{ role: "dbAdmin", db: "pivot_db" }, { role: "userAdmin", db: "pivot_db" }]
});

db.createRole({
  role: "role_admin",
  privileges: [{ resource: { db: "pivot_db", collection: "" }, actions: ["find", "insert", "update", "remove", "createIndex"] }],
  roles: []
});

db.createRole({
  role: "role_seller",
  privileges: [
    { resource: { db: "pivot_db", collection: "col_products_reviews" }, actions: ["find"] },
    { resource: { db: "pivot_db", collection: "col_shipment_tracking" }, actions: ["find", "insert", "update"] }
  ],
  roles: []
});

db.createRole({
  role: "role_buyer",
  privileges: [
    { resource: { db: "pivot_db", collection: "col_users_adress" }, actions: ["find", "insert", "update"] },
    { resource: { db: "pivot_db", collection: "col_products_reviews" }, actions: ["find", "insert"] },
    { resource: { db: "pivot_db", collection: "col_shipment_tracking" }, actions: ["find"] }
  ],
  roles: []
});

db.createRole({
  role: "role_support",
  privileges: [
    { resource: { db: "pivot_db", collection: "col_users_adress" }, actions: ["find"] },
    { resource: { db: "pivot_db", collection: "col_products_reviews" }, actions: ["find"] },
    { resource: { db: "pivot_db", collection: "col_shipment_tracking" }, actions: ["find", "update"] },
    { resource: { db: "pivot_db", collection: "col_logs" }, actions: ["find", "insert"] }
  ],
  roles: []
});

db.createRole({
  role: "role_common",
  privileges: [
    { resource: { db: "pivot_db", collection: "col_products_reviews" }, actions: ["find"] },
    { resource: { db: "pivot_db", collection: "col_users_adress" }, actions: ["find"] }
  ],
  roles: []
});

db.createRole({
  role: "role_not_registered",
  privileges: [
    { resource: { db: "pivot_db", collection: "col_products_reviews" }, actions: ["find"] }
  ],
  roles: []
});

// 7 Cuentas de prueba
const usuarios = [
  { user: "usr_superadmin", pwd: "SuperPass2026!", roles: ["role_superadmin"] },
  { user: "usr_admin", pwd: "AdminPass2026!", roles: ["role_admin"] },
  { user: "usr_seller", pwd: "SellerPass2026!", roles: ["role_seller"] },
  { user: "usr_buyer", pwd: "BuyerPass2026!", roles: ["role_buyer"] },
  { user: "usr_support", pwd: "SupportPass2026!", roles: ["role_support"] },
  { user: "usr_common", pwd: "CommonPass2026!", roles: ["role_common"] },
  { user: "usr_guest", pwd: "GuestPass2026!", roles: ["role_not_registered"] }
];

usuarios.forEach(u => db.createUser({ user: u.user, pwd: u.pwd, roles: u.roles }));
print("01_users_roles completado: 7 roles y 7 usuarios creados.");
