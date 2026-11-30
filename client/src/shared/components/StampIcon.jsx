import { Coffee, Pizza, UtensilsCrossed, Croissant, IceCreamCone, Scissors, Star, Heart, Beer, Sparkles, ShoppingBag, Dumbbell } from 'lucide-react';

export const ICONS = { coffee: Coffee, pizza: Pizza, utensils: UtensilsCrossed, croissant: Croissant, icecream: IceCreamCone, scissors: Scissors, star: Star, heart: Heart, beer: Beer, sparkles: Sparkles, shopping: ShoppingBag, dumbbell: Dumbbell };

export default function StampIcon({ name, ...props }) {
  const Icon = ICONS[name] || Star;
  return <Icon {...props} />;
}
