import { Suspense, useEffect, useMemo, useState } from "react";
import { loadArtwork } from './useBookPageTextures.js';
import { TextureLoader } from 'three';
import { booksConfigMap, SHELF_LAYOUTS, SHELF_GROUP_LAYOUTS } from '../Configs.js';
import Book from './Book.jsx';
import { BookShelf } from './Bookshelf.jsx';

const wood = `${import.meta.env.BASE_URL}textures/wood/1k/godLAST1K.jpg`;

export default function MyWorks({ device }) {
  const booksConfig = booksConfigMap[device];
  const [assetMap, setAssets] = useState(null);
  useEffect(() => {
    // Stable texture objects allow a book to open before its images arrive.
    const loader = new TextureLoader();
    const maps = new Map();
    const add = url => {
      if (maps.has(url)) return;
      maps.set(url, loadArtwork(loader, url));
    };
    for (const book of booksConfig) {
      add(book.coverMap);
      add(book.spineMap);
    }
    add(wood);
    for (const book of booksConfig) add(book.pages[0].pageMap);
    for (const book of booksConfig) add(book.firstPageMap);
    setAssets(maps);
    return () => maps.forEach(texture => texture.dispose());
  }, [booksConfig]);

  const shelfConfig = useMemo(() => SHELF_LAYOUTS[device] || {}, [device]);
  const groupConfig = useMemo(() => SHELF_GROUP_LAYOUTS[device] || {}, [device]);

  if (!assetMap) return null;
  return (
    <group>
      <group
        position={groupConfig.position}
        scale={[groupConfig.scale || 1, groupConfig.scale || 1, groupConfig.scale || 1]}
      >
        <Suspense fallback={null}><BookShelf position={shelfConfig.position} scale={shelfConfig.scale} assetMap={assetMap} /></Suspense>

        {booksConfig.map((cfg) => (
          <Book
            key={cfg.id}
            config={cfg}
            assetMap={assetMap}
            shelfLayout={groupConfig}
          />
        ))}
      </group>
    </group>
  );
}
