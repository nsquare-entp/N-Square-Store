import React from 'react';
import {
  HeartPulse,
  Sparkles,
  Droplets,
  Home,
  Package,
  Dumbbell,
  Scale,
  Pill,
  Heart,
  Leaf,
  Zap,
  CupSoda,
  Palette,
  Flower2,
  Smile,
  ShieldCheck,
  Wind,
  UserCheck,
  Car,
  Sprout,
  ChefHat,
  Layers,
  Tag,
} from 'lucide-react';

interface CategoryIconProps {
  id: string;
  name?: string;
  icon?: string;
  className?: string;
}

export function getCategoryIconElement(id: string, name = '', className = 'w-4 h-4 shrink-0', iconName = '') {
  const key = `${id} ${name} ${iconName}`.toLowerCase();

  // 1. Specific Subcategories
  if (key.includes('dumbbell') || key.includes('category1') || key.includes('protein')) {
    return <Dumbbell className={className} />;
  }
  if (key.includes('scale') || key.includes('category2') || key.includes('weight')) {
    return <Scale className={className} />;
  }
  if (key.includes('pill') || key.includes('category3') || key.includes('supplement') || key.includes('tablet')) {
    return <Pill className={className} />;
  }
  if (key.includes('heart') && !key.includes('heartpulse') || key.includes('category4') || key.includes('gummi')) {
    return <Heart className={className} />;
  }
  if (key.includes('leaf') || key.includes('category5') || key.includes('herb') || key.includes('ayurved')) {
    return <Leaf className={className} />;
  }
  if (key.includes('zap') || key.includes('sports') || key.includes('energy') || key.includes('xs')) {
    return <Zap className={className} />;
  }
  if (key.includes('cupsoda') || key.includes('beverage') || key.includes('drink') || key.includes('oil')) {
    return <CupSoda className={className} />;
  }
  if (key.includes('palette') || key.includes('cosmetic') || key.includes('makeup') || key.includes('lipstick') || key.includes('attitude')) {
    return <Palette className={className} />;
  }
  if (key.includes('flower') || key.includes('herbal_beauty') || key.includes('be bright')) {
    return <Flower2 className={className} />;
  }
  if (key.includes('artistry') || key.includes('serum') || key.includes('skincare')) {
    return <Sparkles className={className} />;
  }
  if (key.includes('smile') || key.includes('oral') || key.includes('glister') || key.includes('toothpaste') || key.includes('teeth')) {
    return <Smile className={className} />;
  }
  if (key.includes('wind') || key.includes('hair') || key.includes('satinique') || key.includes('shampoo')) {
    return <Wind className={className} />;
  }
  if (key.includes('usercheck') || key.includes('men') || key.includes('dynamite') || key.includes('shav')) {
    return <UserCheck className={className} />;
  }
  if (key.includes('body_care') || key.includes('g&h') || key.includes('persona') || key.includes('lotion') || key.includes('talc')) {
    return <Droplets className={className} />;
  }
  if (key.includes('chefhat') || key.includes('cookware') || key.includes('queen') || key.includes('durables') || key.includes('atmosphere')) {
    return <ChefHat className={className} />;
  }
  if (key.includes('car') || key.includes('auto')) {
    return <Car className={className} />;
  }
  if (key.includes('sprout') || key.includes('agri') || key.includes('apsa')) {
    return <Sprout className={className} />;
  }
  if (key.includes('home_care') || key.includes('laundry') || key.includes('dish') || key.includes('cleaner') || key.includes('loc') || key.includes('sa8')) {
    return <Home className={className} />;
  }

  // 2. Top-Level Parent Categories
  if (key.includes('heartpulse') || key.includes('nutri') || key.includes('wellness')) {
    return <HeartPulse className={className} />;
  }
  if (key.includes('sparkle') || key.includes('beauty')) {
    return <Sparkles className={className} />;
  }
  if (key.includes('droplet') || key.includes('personal')) {
    return <Droplets className={className} />;
  }
  if (key.includes('home') || key.includes('living')) {
    return <Home className={className} />;
  }
  if (key.includes('package') || key.includes('other') || key.includes('accessor')) {
    return <Package className={className} />;
  }

  if (key.includes('tag')) {
    return <Tag className={className} />;
  }

  return <Layers className={className} />;
}

export default function CategoryIcon({ id, name, icon, className = 'w-4 h-4 shrink-0' }: CategoryIconProps) {
  return getCategoryIconElement(id, name, className, icon);
}
