import { useMemo } from "react";
import { booksConfigMap, SHELF_LAYOUTS, SHELF_GROUP_LAYOUTS } from '../Configs.js';
import Book from './Book.jsx';
import { BookShelf } from './Bookshelf.jsx';

export default function MyWorks({ device, assetMap }) {
  const booksConfig = booksConfigMap[device];
  const shelfConfig = useMemo(() => SHELF_LAYOUTS[device] || {}, [device]);
  const groupConfig = useMemo(() => SHELF_GROUP_LAYOUTS[device] || {}, [device]);

  return (
    <group>
      <group
        position={groupConfig.position}
        scale={[groupConfig.scale || 1, groupConfig.scale || 1, groupConfig.scale || 1]}
      >
        <BookShelf position={shelfConfig.position} scale={shelfConfig.scale} assetMap={assetMap} />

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
