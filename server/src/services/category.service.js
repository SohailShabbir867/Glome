import { Category } from '../models/Category.model.js';
import { Product } from '../models/Product.model.js';
import { ApiError } from '../utils/ApiError.js';

// Categories with how many active products each one has (children are rolled up into parents).
export const listCategories = async ({ includeInactive = false } = {}) => {
  const filter = includeInactive ? {} : { isActive: true };
  const [categories, counts] = await Promise.all([
    Category.find(filter).sort({ sortOrder: 1, name: 1 }).lean(),
    Product.aggregate([
      { $match: { isActive: true } },
      // Include a real product photo in the existing count query, with no extra per-category lookups.
      { $group: { _id: '$category', count: { $sum: 1 }, photo: { $first: { $arrayElemAt: ['$images.url', 0] } } } },
    ]),
  ]);

  const own = new Map(counts.map((c) => [c._id.toString(), c.count]));
  const photos = new Map(counts.map((c) => [c._id.toString(), c.photo]));
  const rolled = new Map(categories.map((c) => [c._id.toString(), own.get(c._id.toString()) || 0]));
  for (const c of categories) {
    if (c.parent) {
      const key = c.parent.toString();
      if (!photos.get(key)) photos.set(key, photos.get(c._id.toString()));
      rolled.set(key, (rolled.get(key) || 0) + (own.get(c._id.toString()) || 0));
    }
  }
  return categories.map((c) => ({
    ...c,
    productCount: rolled.get(c._id.toString()) || 0,
    ...(!includeInactive && { previewImage: c.image?.url || photos.get(c._id.toString()) }),
  }));
};

export const createCategory = async (data) => {
  if (data.parent) {
    const parent = await Category.findById(data.parent);
    if (!parent) throw ApiError.badRequest('Parent category does not exist');
    if (parent.parent) throw ApiError.badRequest('Categories can only be two levels deep');
  }
  return Category.create(data);
};

export const updateCategory = async (id, data) => {
  if (data.parent && data.parent.toString() === id.toString()) {
    throw ApiError.badRequest('A category cannot be its own parent');
  }
  const category = await Category.findById(id);
  if (!category) throw ApiError.notFound('Category not found');
  // Keep updates within the same two-level tree enforced on creation.
  if (data.parent) {
    const [parent, childCount] = await Promise.all([
      Category.findById(data.parent),
      Category.countDocuments({ parent: id }),
    ]);
    if (!parent) throw ApiError.badRequest('Parent category does not exist');
    if (parent.parent || childCount) throw ApiError.badRequest('Categories can only be two levels deep');
  }
  category.set(data);
  await category.save();
  return category;
};

export const deleteCategory = async (id) => {
  const [products, children] = await Promise.all([
    Product.countDocuments({ category: id }),
    Category.countDocuments({ parent: id }),
  ]);
  if (products > 0) throw ApiError.conflict('Move or archive this category\'s products first');
  if (children > 0) throw ApiError.conflict('Delete the sub-categories first');
  const deleted = await Category.findByIdAndDelete(id);
  if (!deleted) throw ApiError.notFound('Category not found');
};
