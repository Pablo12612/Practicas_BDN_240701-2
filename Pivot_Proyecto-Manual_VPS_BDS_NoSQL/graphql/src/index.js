const { ApolloServer } = require('@apollo/server');
const { startStandaloneServer } = require('@apollo/server/standalone');
const { MongoClient, ObjectId } = require('mongodb');

const MONGO_URI = process.env.MONGO_URI;
const MONGO_DB = process.env.MONGO_DB || 'db_test_7b';
const PORT = parseInt(process.env.PORT || '4000', 10);

let db;

async function registrarLog(ctx, operacion, coleccion, docId, descripcion, estado, prevData = null, newData = null) {
  await db.collection('col_logs').insertOne({
    timestamp: new Date(),
    operacion,
    usuario: ctx.usuario || 'anonimo',
    rol: ctx.rol || 'not_registered',
    ip: ctx.ip || '0.0.0.0',
    coleccion,
    documento: String(docId || 'N/A'),
    descripcion,
    estado,
    datos_anteriores: prevData,
    datos_posteriores: newData
  });
}

const typeDefs = `#graphql
  type Review {
    id: ID!
    pg_product_id: Int!
    pg_user_id: Int!
    rating: Int!
    comment: String!
    verified_purchase: Boolean
  }

  type Shipment {
    id: ID!
    tracking_code: String!
    pg_order_id: Int!
    pg_user_id: Int!
    status: String!
    carrier: String
  }

  type Query {
    reviews(minRating: Int, limit: Int, offset: Int): [Review!]!
    shipmentsByStatus(status: String!): [Shipment!]!
  }

  type Mutation {
    createReview(pg_product_id: Int!, pg_user_id: Int!, rating: Int!, comment: String!): Review!
    updateShipmentStatus(tracking_code: String!, new_status: String!): Shipment!
    deleteReview(id: ID!): Boolean!
  }
`;

const resolvers = {
  Query: {
    reviews: async (_, { minRating = 1, limit = 10, offset = 0 }, ctx) => {
      const docs = await db.collection('col_products_reviews')
        .find({ rating: { $gte: minRating } })
        .skip(offset)
        .limit(limit)
        .toArray();
      await registrarLog(ctx, 'READ', 'col_products_reviews', 'FILTER_QUERY', `Consulta de reseñas con rating >= ${minRating}`, 'SUCCESS');
      return docs.map(d => ({ ...d, id: d._id.toString() }));
    },
    shipmentsByStatus: async (_, { status }, ctx) => {
      const docs = await db.collection('col_shipment_tracking').find({ status }).toArray();
      await registrarLog(ctx, 'READ', 'col_shipment_tracking', 'STATUS_QUERY', `Consulta de envíos en estado ${status}`, 'SUCCESS');
      return docs.map(d => ({ ...d, id: d._id.toString() }));
    }
  },
  Mutation: {
    createReview: async (_, args, ctx) => {
      if (!['superadmin', 'admin', 'buyer'].includes(ctx.rol)) {
        await registrarLog(ctx, 'CREATE', 'col_products_reviews', 'DENIED', `Intento no autorizado por rol ${ctx.rol}`, 'DENIED');
        throw new Error(`Acceso denegado: el rol '${ctx.rol}' no puede crear reseñas.`);
      }
      const doc = { ...args, verified_purchase: true, created_at: new Date() };
      const res = await db.collection('col_products_reviews').insertOne(doc);
      await registrarLog(ctx, 'CREATE', 'col_products_reviews', res.insertedId, 'Nueva reseña creada vía GraphQL', 'SUCCESS', null, doc);
      return { ...doc, id: res.insertedId.toString() };
    },
    updateShipmentStatus: async (_, { tracking_code, new_status }, ctx) => {
      if (!['superadmin', 'admin', 'seller', 'support'].includes(ctx.rol)) {
        await registrarLog(ctx, 'UPDATE', 'col_shipment_tracking', tracking_code, `Intento de actualización denegado para rol ${ctx.rol}`, 'DENIED');
        throw new Error(`Acceso denegado: el rol '${ctx.rol}' no puede actualizar envíos.`);
      }
      const prev = await db.collection('col_shipment_tracking').findOne({ tracking_code });
      if (!prev) throw new Error('Código de rastreo no encontrado');
      await db.collection('col_shipment_tracking').updateOne({ tracking_code }, { $set: { status: new_status, updated_at: new Date() } });
      const updated = await db.collection('col_shipment_tracking').findOne({ tracking_code });
      await registrarLog(ctx, 'UPDATE', 'col_shipment_tracking', prev._id, `Estado cambiado a ${new_status}`, 'SUCCESS', { status: prev.status }, { status: new_status });
      return { ...updated, id: updated._id.toString() };
    },
    deleteReview: async (_, { id }, ctx) => {
      if (!['superadmin', 'admin'].includes(ctx.rol)) {
        await registrarLog(ctx, 'DELETE', 'col_products_reviews', id, `Intento de eliminación denegado para rol ${ctx.rol}`, 'DENIED');
        throw new Error(`Acceso denegado: el rol '${ctx.rol}' no tiene privilegios para eliminar reseñas.`);
      }
      const prev = await db.collection('col_products_reviews').findOne({ _id: new ObjectId(id) });
      const res = await db.collection('col_products_reviews').deleteOne({ _id: new ObjectId(id) });
      await registrarLog(ctx, 'DELETE', 'col_products_reviews', id, 'Reseña eliminada vía GraphQL', 'SUCCESS', prev, null);
      return res.deletedCount === 1;
    }
  }
};

async function start() {
  const client = new MongoClient(MONGO_URI);
  await client.connect();
  db = client.db(MONGO_DB);
  const server = new ApolloServer({ typeDefs, resolvers });
  const { url } = await startStandaloneServer(server, {
    listen: { port: PORT },
    context: async ({ req }) => ({
      usuario: req.headers['x-user'] || 'usr_guest',
      rol: req.headers['x-role'] || 'not_registered',
      ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress
    })
  });
  console.log(`GraphQL listo en ${url}`);
}

start().catch(console.error);
