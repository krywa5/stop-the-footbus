import type React from 'react';
import { cn } from '@/lib/utils';

export type CardProps = React.HTMLAttributes<HTMLDivElement>;

export const Card: React.FC<CardProps> = ({ className, ...props }) => {
  return (
    <div
      className={cn(
        'rounded-xl border border-border/80 bg-card/90 text-card-foreground shadow-lg backdrop-blur-sm',
        className,
      )}
      {...props}
    />
  );
};

export const CardHeader: React.FC<CardProps> = ({ className, ...props }) => {
  return (
    <div className={cn('flex flex-col space-y-1.5 p-6', className)} {...props} />
  );
};

export type CardTitleProps = React.HTMLAttributes<HTMLHeadingElement>;

export const CardTitle: React.FC<CardTitleProps> = ({ className, ...props }) => {
  return (
    <h3
      className={cn('text-lg sm:text-xl font-bold leading-tight tracking-tight', className)}
      {...props}
    />
  );
};

export type CardDescriptionProps = React.HTMLAttributes<HTMLParagraphElement>;

export const CardDescription: React.FC<CardDescriptionProps> = ({ className, ...props }) => {
  return (
    <p className={cn('text-sm text-muted-foreground', className)} {...props} />
  );
};

export const CardContent: React.FC<CardProps> = ({ className, ...props }) => {
  return (
    <div
      className={cn('p-6 [&:not(:first-child)]:pt-0', className)}
      {...props}
    />
  );
};

export const CardFooter: React.FC<CardProps> = ({ className, ...props }) => {
  return (
    <div
      className={cn('flex items-center p-6 [&:not(:first-child)]:pt-0', className)}
      {...props}
    />
  );
};
