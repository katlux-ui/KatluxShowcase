import mongoose from 'mongoose'

/**
 * Mongoose Schema definition for NoSQL 'products' collection.
 */
const ProductSchema = new mongoose.Schema({
  sku: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: { type: String },
  price: { type: Number, required: true, default: 0 },
  category: { type: String, required: true },
  parentId: { type: String, default: null },
  tags: [{ type: String }],
  stock: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
})

export const ProductModel = mongoose.model('products', ProductSchema)
