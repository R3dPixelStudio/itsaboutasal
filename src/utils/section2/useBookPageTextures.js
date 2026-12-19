import { useEffect, useState } from 'react';
import { SRGBColorSpace, TextureLoader } from 'three';

const loader = new TextureLoader();

export function useBookPageTextures(pages, isSelected, firstSpread) {
  const [loaded, setLoaded] = useState(null);

  useEffect(() => {
    if (!isSelected) return;

    let active = true;
    const owned = new Set();
    const load = async ({ pageMap }, index) => {
      if (index === 0 && firstSpread) return firstSpread;
      const texture = await loader.loadAsync(pageMap);
      if (!active) {
        texture.dispose();
        return null;
      }
      texture.colorSpace = SRGBColorSpace;
      owned.add(texture);
      return texture;
    };
    Promise.allSettled(pages.map(load)).then((results) => {
      if (!active) return;
      setLoaded({
        pages,
        maps: results.map((result) => result.status === 'fulfilled' ? result.value : null),
      });
    });

    return () => {
      active = false;
      owned.forEach((texture) => texture.dispose());
      setLoaded(null);
    };
  }, [pages, isSelected, firstSpread]);

  return isSelected && loaded?.pages === pages ? loaded.maps : null;
}
