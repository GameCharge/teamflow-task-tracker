import type { Tag } from '../../types';

interface TagBadgeProps {
  tag: Pick<Tag, 'name' | 'color'>;
}

export function TagBadge({ tag }: TagBadgeProps) {
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium border"
      style={{
        backgroundColor: `${tag.color}12`,
        borderColor: `${tag.color}30`,
        color: tag.color,
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: tag.color }}
      />
      {tag.name}
    </span>
  );
}
