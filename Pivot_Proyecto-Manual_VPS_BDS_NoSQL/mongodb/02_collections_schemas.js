db = db.getSiblingDB('pivot_db');

// 1. col_users_adress
db.createCollection("col_users_adress", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["pg_user_id", "street", "city", "state", "postal_code", "is_default"],
      properties: {
        pg_user_id: { bsonType: "int", minimum: 1 },
        street: { bsonType: "string", minLength: 5 },
        city: { bsonType: "string", minLength: 2 },
        state: { bsonType: "string", minLength: 2 },
        postal_code: { bsonType: "string", pattern: "^[0-9]{5}$" },
        is_default: { bsonType: "bool" }
      }
    }
  }
});

// 2. col_products_reviews
db.createCollection("col_products_reviews", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["pg_product_id", "pg_user_id", "rating", "comment"],
      properties: {
        pg_product_id: { bsonType: "int", minimum: 1 },
        pg_user_id: { bsonType: "int", minimum: 1 },
        rating: { bsonType: "int", minimum: 1, maximum: 5 },
        comment: { bsonType: "string", minLength: 3 },
        verified_purchase: { bsonType: "bool" }
      }
    }
  }
});

// 3. col_shipment_tracking
db.createCollection("col_shipment_tracking", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["tracking_code", "pg_order_id", "pg_user_id", "status", "carrier"],
      properties: {
        tracking_code: { bsonType: "string", minLength: 6 },
        pg_order_id: { bsonType: "int", minimum: 1 },
        pg_user_id: { bsonType: "int", minimum: 1 },
        status: { enum: ["PENDING", "IN_TRANSIT", "DELIVERED", "CANCELLED"] },
        carrier: { bsonType: "string" }
      }
    }
  }
});

// 4. col_logs
db.createCollection("col_logs");
print("02_collections_schemas completado: 4 colecciones con JSON Schema creadas.");
