import { avatarGradient, getInitials } from '../lib/format';

export function Avatar({
  name,
  photoPath,
  size = 'md',
  className = '',
}: {
  name: string;
  photoPath?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const sizes = {
    xs: 'h-7 w-7 text-xs',
    sm: 'h-9 w-9 text-xs',
    md: 'h-12 w-12 text-sm',
    lg: 'h-16 w-16 text-lg',
    xl: 'h-20 w-20 text-xl',
  };

  if (photoPath) {
    return (
      <img
        src={photoPath}
        alt={name}
        className={`${sizes[size]} shrink-0 rounded-full border-2 border-white object-cover shadow-sm ${className}`}
      />
    );
  }

  return (
    <div
      className={`${sizes[size]} flex shrink-0 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br font-bold text-white shadow-sm ${avatarGradient(name)} ${className}`}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
}
