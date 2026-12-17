const black = {color: '#19191c', fabric: 'Black'};
const charcoal = {color: '#49494c', fabric: 'Charcoal'};
const white = {color: '#f4f4f0', fabric: 'White'};
const heather = {color: '#a4a4a3', fabric: '112-Heather-Grey'};
const navy = {color: '#202a40', fabric: 'Navy'};
const royal = {color: '#19458c', fabric: 'Royal'};
const red = {color: '#a91527', fabric: 'Red'};
const loden = {color: '#53543b', fabric: 'Loden-115'};
const khaki = {color: '#b7a787', fabric: ' Khaki-112'};
const coffee = {color: '#524036', fabric: 'Coffee'};

function colorway(name, front, back = front) {
  const frontFabric = front.fabric + '.jpg';
  const backFabric = back.fabric + '.jpg';
  const fabrics = [frontFabric, backFabric, frontFabric, frontFabric, frontFabric, backFabric, backFabric];
  const params = new URLSearchParams({'1': '1', height: '150', 'p.tn': fabrics.join(','), width: '150'});
  return {
    name, front: front.color, back: back.color, heather: front === heather,
    image: 'https://richardson.picarioxpo.com/112_FINAL.pfs?' + params,
  };
}

// THP Wholesale Richardson 112 stock colors, size M/L.
export const richardsonColors = [
  colorway('Black', black),
  colorway('Black / White', black, white),
  colorway('Black / Charcoal', black, charcoal),
  colorway('Heather Grey / Black', heather, black),
  colorway('Heather Grey / White', heather, white),
  colorway('Navy', navy),
  colorway('Navy / White', navy, white),
  colorway('White', white),
  colorway('Royal / White', royal, white),
  colorway('Red / White', red, white),
  colorway('Loden / Black', loden, black),
  colorway('Khaki / Coffee', khaki, coffee),
];
