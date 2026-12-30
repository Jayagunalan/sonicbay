import { Document } from '@langchain/core/documents';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import Product from '../models/Product.js';
import { STORE_KNOWLEDGE } from './storeKnowledge.js';

const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 150;

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: CHUNK_SIZE,
  chunkOverlap: CHUNK_OVERLAP,
});

const inr = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;

function stockLabel(stock) {
  const count = Number(stock || 0);
  if (count <= 0) return 'Out of stock';
  if (count <= 5) return `Low stock (${count} left)`;
  return `In stock (${count} available)`;
}

function discountLabel(price, mrp) {
  if (!mrp || mrp <= price) return '';
  const percent = Math.round(((mrp - price) / mrp) * 100);
  return percent > 0 ? `${percent}% off` : '';
}

/** Build one crisp, self-contained text block for a public product. */
export function productText(product) {
  const specs = product.specs || {};
  const specParts = [
    specs.driver ? `Driver: ${specs.driver}` : '',
    specs.impedance ? `Impedance: ${specs.impedance}` : '',
    specs.frequency ? `Frequency: ${specs.frequency}` : '',
    specs.batteryOrCable ? `Battery/Cable: ${specs.batteryOrCable}` : '',
    specs.weight ? `Weight: ${specs.weight}` : '',
  ].filter(Boolean);

  const discount = discountLabel(product.price, product.mrp);
  const rating =
    product.ratingCount > 0 || product.ratingAvg > 0
      ? `Rated ${Number(product.ratingAvg || 0).toFixed(1)} out of 5 from ${Number(product.ratingCount || 0)} ratings.`
      : 'No customer ratings yet.';

  const features = Array.isArray(product.features) && product.features.length
    ? `Features: ${product.features.join(', ')}.`
    : '';

  const description = String(product.description || '').trim();

  return [
    `${product.name} by ${product.brand}.`,
    `Category: ${product.category} (${product.type || 'Headphones'}).`,
    `Connectivity: ${product.connectivity}${product.connector ? `, connector: ${product.connector}` : ''}.`,
    `Sound signature: ${product.soundSignature || 'studio'}.`,
    `Price: ${inr(product.price)}${product.mrp && product.mrp > product.price ? ` (MRP ${inr(product.mrp)}, ${discount})` : ''}.`,
    `Availability: ${stockLabel(product.stock)}.`,
    features,
    specParts.length ? `Specs: ${specParts.join('; ')}.` : '',
    rating,
    description,
  ]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function chunkIntoDocuments({ docId, text, metadata }) {
  const pieces = await splitter.splitText(text);
  const parts = pieces.length ? pieces : [text];
  return parts.map(
    (pageContent, index) =>
      new Document({
        pageContent,
        metadata: {
          ...metadata,
          docId: parts.length > 1 ? `${docId}#${index}` : docId,
          sourceDocId: docId,
          chunkIndex: index,
        },
      }),
  );
}

/** Load active, public products (read-only) and turn them into Documents. */
export async function buildProductDocuments() {
  const products = await Product.find({ isActive: true })
    .select(
      'name title brand category type connectivity connector soundSignature features price mrp stock specs description ratingAvg ratingCount slug updatedAt',
    )
    .lean();

  const documents = [];
  for (const product of products) {
    const built = await chunkIntoDocuments({
      docId: `product:${product._id}`,
      text: productText(product),
      metadata: {
        sourceType: 'product',
        sourceId: String(product._id),
        slug: product.slug || '',
        name: product.name || '',
        brand: product.brand || '',
        category: product.category || 'Headphones',
        inStock: Number(product.stock || 0) > 0,
        price: Number(product.price || 0),
        updatedAt: product.updatedAt ? new Date(product.updatedAt).toISOString() : null,
      },
    });
    documents.push(...built);
  }
  return documents;
}

/** Convert store-help knowledge entries into chunked Documents. */
export async function buildKnowledgeDocuments() {
  const documents = [];
  for (const entry of STORE_KNOWLEDGE) {
    const built = await chunkIntoDocuments({
      docId: `faq:${entry.slug}`,
      text: `${entry.title}. ${entry.content}`,
      metadata: {
        sourceType: 'store-help',
        sourceId: entry.slug,
        title: entry.title,
        category: entry.category || 'Store Help',
        inStock: true,
        updatedAt: new Date().toISOString(),
      },
    });
    documents.push(...built);
  }
  return documents;
}

/** All public SonicBay documents for the RAG index. Never includes users or orders. */
export async function buildAllDocuments() {
  const [products, knowledge] = await Promise.all([
    buildProductDocuments(),
    buildKnowledgeDocuments(),
  ]);
  return [...products, ...knowledge];
}

export default buildAllDocuments;
