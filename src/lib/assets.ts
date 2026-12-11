export const GENERATED_ASSETS = {
  heroKitchen: '/src/assets/images/hero_food_rescue_1795607652246.jpg',
  banquetBiryani: '/src/assets/images/meal_banquet_biryani_1795607653802.jpg',
  artisanBakery: '/src/assets/images/meal_artisan_bakery_1795607652740.jpg',
  freshProduce: '/src/assets/images/meal_fresh_produce_1795607656747.jpg',
  communityHandover: '/src/assets/images/meal_community_handover_1795607657491.jpg',
} as const;

export const SAMPLE_FOOD_PHOTOS = [
  {
    id: 'banquet-trays',
    label: 'Sealed Banquet Biryani & Dal Trays',
    imageUrl: GENERATED_ASSETS.banquetBiryani,
    category: 'Cooked Meals' as const,
  },
  {
    id: 'artisan-bakery',
    label: 'Whole-Wheat Bread & Bakery Crates',
    imageUrl: GENERATED_ASSETS.artisanBakery,
    category: 'Bakery' as const,
  },
  {
    id: 'fresh-produce',
    label: 'Sorted Market Produce Crates',
    imageUrl: GENERATED_ASSETS.freshProduce,
    category: 'Raw Produce' as const,
  },
] as const;
