// Editorial swatches refer only to local artwork. They carry no SKU, price or inventory.
export const RACK_GARMENTS = [
  ['onyx', 'Onyx', '#282a2e'],
  ['navy', 'Midnight', '#263a60'],
  ['forest', 'Forest', '#4c5e44'],
  ['cream', 'Ivory', '#ece6db'],
  ['terracotta', 'Terracotta', '#c65628'],
  ['burgundy', 'Burgundy', '#742434'],
  ['slate', 'Slate', '#8a8d91'],
].map(([id, name, hex]) => ({
  id, name, hex,
  front: '/images/rack/puffer-' + id + '-front.webp',
  back: '/images/rack/puffer-' + id + '-back.webp',
}));
