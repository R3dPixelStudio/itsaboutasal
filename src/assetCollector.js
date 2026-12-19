import { booksConfigMap, BG_LAYOUTS, SVG_DRAW_BG_IMAGES, SVG_DRAW_GROUPS } from './utils/Configs';

export function collectAssetPaths(device) {
  const texturePaths = new Set();
  const modelPaths = new Set();
  const svgPaths = new Set(); 
  

  // Collect Hover Images (from SvgDraw config)
  SVG_DRAW_BG_IMAGES.forEach(img => {
    if (img.url) texturePaths.add(img.url);
  });

  // Collect Concrete Wall Background Assets 
  const deviceBgConfig = BG_LAYOUTS[device];
  if (deviceBgConfig) {
    if (deviceBgConfig.map) texturePaths.add(deviceBgConfig.map);
    if (deviceBgConfig.normalMap) texturePaths.add(deviceBgConfig.normalMap);
    if (device === 'mobile' && deviceBgConfig.roughnessMap) texturePaths.add(deviceBgConfig.roughnessMap);
  }

  //  Hardcoded Extras (Only load shelf model for non-mobile)
  const BASE = import.meta.env.BASE_URL;

  if (device !== 'mobile') {
    texturePaths.add(`${BASE}images/light.png`);
    texturePaths.add(`${BASE}textures/wood/1k/godLAST1K.jpg`);
    // Include everything visible through the glass covers. Later pages stream on selection.
    for (const book of booksConfigMap[device]) {
      texturePaths.add(book.coverMap);
      texturePaths.add(book.spineMap);
      texturePaths.add(book.firstPageMap);
      texturePaths.add(book.pages[0].pageMap);
    }
    modelPaths.add(`${BASE}models/shelfcombinednomat4.glb`);
  }

   // Collect SVGs (from SvgDraw config) 
  SVG_DRAW_GROUPS.forEach(group => {
    group.parts.forEach(part => {
        const url = typeof part === 'string' ? part : part.url;
        svgPaths.add(url);
    });
  });

  return {
    texturePaths: Array.from(texturePaths),
    modelPaths: Array.from(modelPaths),
    svgPaths: Array.from(svgPaths),
    
  };
}
