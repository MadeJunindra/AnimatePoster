// Shared app state. Everything that changes while the app runs lives here.
export const S = {
  W: 1080, H: 1920,      // working size (width is always 1080)
  D: null,               // RGBA pixels of the poster at working size
  img: null,             // poster drawn at working size (canvas)
  nodes: [],             // detected element tree
  flat: [],              // same nodes, flattened
  bg: [243, 240, 232],   // poster background colour
  accent: [215, 255, 58],// most vivid colour in the poster
  dur: 10,               // video length in seconds
  preset: 'pas',         // animation preset id (src/effects/animations.js)
  bgfx: 'rain',          // background effect id (src/effects/backgrounds.js)
  boxes: false,          // draw detected boxes on the preview
  playing: true, t0: 0, tPause: 0,
  ratio: '9:16',         // output ratio: 9:16 | 4:5 | 1:1
  outro: false,          // elements leave at the end (for looping videos)
  format: 'mp4',         // mp4 | gif
  sel: null,             // element selected in the editor
  manual: [],            // boxes the user marked by hand, poster coords [x0,y0,x1,y1]
  drawMode: false,       // dragging on the preview marks a new element
  plate: null,           // textured posters: background without the elements
  layers: [],            // extra transparent PNGs stacked on the poster: { name, D, same }
  posLayer: null,        // index of the layer being moved/resized on the preview
  basePlate: null,       // busy poster used as a still background behind layers
  textured: false,
  name: 'poster',
  introEnd: 4,           // when the last entrance animation finishes
};

export const ROLE_NAMES = {
  panel: 'Kartu', image: 'Foto', reveal: 'Judul', hero: 'Harga/angka', cta: 'Tombol',
  badge: 'Logo', hline: 'Garis', vline: 'Garis', text: 'Teks',
};
export const ROLE_COLORS = {
  panel: '#3b82f6', image: '#ec4899', reveal: '#f97316', hero: '#16a34a', cta: '#d7ff3a',
  badge: '#a855f7', hline: '#64748b', vline: '#64748b', text: '#0ea5e9',
};
