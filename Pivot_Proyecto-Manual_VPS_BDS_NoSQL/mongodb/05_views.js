db = db.getSiblingDB('pivot_db');

// 5 Vistas obligatorias
db.createView("vw_top_rated_reviews", "col_products_reviews", [{ $match: { rating: { $gte: 4 } } }]);
db.createView("vw_active_shipments", "col_shipment_tracking", [{ $match: { status: { $in: ["PENDING", "IN_TRANSIT"] } } }]);
db.createView("vw_delivered_shipments", "col_shipment_tracking", [{ $match: { status: "DELIVERED" } }]);
db.createView("vw_default_addresses", "col_users_adress", [{ $match: { is_default: true } }]);
db.createView("vw_product_avg_rating", "col_products_reviews", [
  { $group: { _id: "$pg_product_id", avgRating: { $avg: "$rating" }, totalReviews: { $sum: 1 } } }
]);

print("05_views completado: 5 vistas creadas.");
