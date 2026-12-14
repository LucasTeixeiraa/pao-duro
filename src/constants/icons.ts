export interface MaterialIconOption {
  name: string;
  label: string;
}

/** Ícones para categorias de despesa (variável e fixa). */
export const EXPENSE_ICONS: MaterialIconOption[] = [
  { name: 'restaurant', label: 'Alimentação' },
  { name: 'local-grocery-store', label: 'Mercado' },
  { name: 'lunch-dining', label: 'Lanches' },
  { name: 'bakery-dining', label: 'Padaria' },
  { name: 'local-cafe', label: 'Café' },
  { name: 'local-bar', label: 'Bebidas' },
  { name: 'shopping-cart', label: 'Compras' },
  { name: 'directions-car', label: 'Transporte' },
  { name: 'directions-bus', label: 'Ônibus' },
  { name: 'local-gas-station', label: 'Combustível' },
  { name: 'local-parking', label: 'Estacion.' },
  { name: 'home', label: 'Moradia' },
  { name: 'receipt-long', label: 'Contas' },
  { name: 'wifi', label: 'Internet' },
  { name: 'electric-bolt', label: 'Energia' },
  { name: 'water-drop', label: 'Água' },
  { name: 'phone-android', label: 'Telefone' },
  { name: 'subscriptions', label: 'Assinaturas' },
  { name: 'medical-services', label: 'Saúde' },
  { name: 'local-pharmacy', label: 'Farmácia' },
  { name: 'fitness-center', label: 'Academia' },
  { name: 'spa', label: 'Bem-estar' },
  { name: 'content-cut', label: 'Beleza' },
  { name: 'school', label: 'Educação' },
  { name: 'movie', label: 'Lazer' },
  { name: 'sports-esports', label: 'Games' },
  { name: 'sports-soccer', label: 'Esportes' },
  { name: 'flight', label: 'Viagem' },
  { name: 'checkroom', label: 'Vestuário' },
  { name: 'pets', label: 'Pets' },
  { name: 'child-care', label: 'Filhos' },
  { name: 'card-giftcard', label: 'Presentes' },
  { name: 'volunteer-activism', label: 'Doações' },
  { name: 'build', label: 'Manutenção' },
  { name: 'request-quote', label: 'Impostos' },
  { name: 'category', label: 'Outros' },
];

/** Ícones para categorias de receita. */
export const INCOME_ICONS: MaterialIconOption[] = [
  { name: 'payments', label: 'Salário' },
  { name: 'work', label: 'Trabalho' },
  { name: 'attach-money', label: 'Dinheiro' },
  { name: 'savings', label: 'Poupança' },
  { name: 'trending-up', label: 'Rendimentos' },
  { name: 'account-balance', label: 'Banco' },
  { name: 'replay', label: 'Reembolso' },
  { name: 'redeem', label: 'Bônus' },
  { name: 'card-giftcard', label: 'Presente' },
  { name: 'sell', label: 'Vendas' },
  { name: 'storefront', label: 'Negócio' },
  { name: 'handshake', label: 'Freelance' },
  { name: 'real-estate-agent', label: 'Aluguel' },
  { name: 'emoji-events', label: 'Prêmios' },
  { name: 'currency-exchange', label: 'Câmbio' },
  { name: 'volunteer-activism', label: 'Ajuda' },
  { name: 'celebration', label: 'Extras' },
  { name: 'category', label: 'Outros' },
];

/** Despesas fixas: contas e mensalidades primeiro. */
const FIXED_FIRST = [
  'home', 'receipt-long', 'wifi', 'electric-bolt', 'water-drop', 'phone-android',
  'subscriptions', 'school', 'fitness-center', 'medical-services',
];

/** Ícones sugeridos conforme o tipo da categoria (receita x despesa). */
export function getCategoryIcons(classification: string): MaterialIconOption[] {
  if (classification === 'receita') return INCOME_ICONS;
  if (classification === 'despesa_fixa') {
    const first = FIXED_FIRST.map((n) => EXPENSE_ICONS.find((i) => i.name === n)!).filter(Boolean);
    return [...first, ...EXPENSE_ICONS.filter((i) => !FIXED_FIRST.includes(i.name))];
  }
  return EXPENSE_ICONS;
}

/** Todos os ícones disponíveis (compatibilidade). */
export const GOOGLE_MATERIAL_ICONS: MaterialIconOption[] = [
  ...EXPENSE_ICONS,
  ...INCOME_ICONS.filter((i) => !EXPENSE_ICONS.some((e) => e.name === i.name)),
];

export const CATEGORY_PALETTE: string[] = [
  '#6366F1', // Indigo Neon
  '#38BDF8', // Sky Blue
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#F43F5E', // Rose
  '#A855F7', // Purple
  '#EC4899', // Pink
  '#14B8A6', // Teal
  '#F97316', // Orange
  '#84CC16', // Lime
  '#06B6D4', // Cyan
  '#64748B', // Slate
];
