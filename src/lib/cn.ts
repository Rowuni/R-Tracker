import clsx, { type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Combine des classes Tailwind ; en cas de conflit (w-full / w-auto…), la dernière l'emporte. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
