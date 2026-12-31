import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { buttonClasses, type ButtonSize } from '@/components/ui/button';

interface ExternalLinkProps {
  href: string;
  icon: LucideIcon;
  size?: ButtonSize;
  className?: string;
  children: ReactNode;
}

export function ExternalLink({ href, icon: Icon, size = 'sm', className, children }: ExternalLinkProps) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', size, className)}>
      <Icon /> {children}
    </a>
  );
}
