import { Channel } from '../types';
import { hexToRgba } from '../utils/storage';

interface ChannelAvatarProps {
  channel: Pick<Channel, 'name' | 'avatarEmoji' | 'avatarImage' | 'brandColor'>;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-9 h-9 text-lg',
  md: 'w-11 h-11 text-xl',
  lg: 'w-14 h-14 text-2xl',
  xl: 'w-20 h-20 text-4xl',
};

export function ChannelAvatar({ channel, size = 'md', className = '' }: ChannelAvatarProps) {
  const ringStyle = {
    borderColor: hexToRgba(channel.brandColor || '#FFD600', 0.65),
    backgroundColor: hexToRgba(channel.brandColor || '#FFD600', 0.14),
  };

  return (
    <div
      className={`${SIZE_MAP[size]} rounded-full overflow-hidden shrink-0 flex items-center justify-center border-2 select-none ${className}`}
      style={ringStyle}
      aria-hidden="true"
    >
      {channel.avatarImage ? (
        <img
          src={channel.avatarImage}
          alt={channel.name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : (
        <span className="leading-none">{channel.avatarEmoji || '🎬'}</span>
      )}
    </div>
  );
}
