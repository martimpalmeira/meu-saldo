import type { ColorKey } from "./colors"
import type { IconKey } from "./icons"

type Group = "essentials" | "lifestyle" | "savings"

export type DefaultCategory = {
  name: string
  icon: IconKey
  color: ColorKey
  budgetGroup?: Group
  children?: { name: string; icon: IconKey; budgetGroup?: Group }[]
}

/**
 * Default categories created for every new user (spec 6.7). Subcategories inherit the parent's
 * color and budget group unless they set their own group (e.g. Restaurantes is lifestyle).
 */
export const DEFAULT_EXPENSE_CATEGORIES: DefaultCategory[] = [
  {
    name: "Moradia",
    icon: "house",
    color: 1,
    budgetGroup: "essentials",
    children: [
      { name: "Aluguel/financiamento", icon: "key" },
      { name: "Condomínio", icon: "building" },
      { name: "Energia", icon: "zap" },
      { name: "Água", icon: "droplet" },
      { name: "Internet e telefone", icon: "wifi" },
      { name: "Manutenção", icon: "wrench" },
    ],
  },
  {
    name: "Alimentação",
    icon: "utensils",
    color: 6,
    budgetGroup: "essentials",
    children: [
      { name: "Mercado", icon: "cart" },
      { name: "Restaurantes", icon: "restaurant", budgetGroup: "lifestyle" },
      { name: "Delivery", icon: "bike", budgetGroup: "lifestyle" },
      { name: "Padaria e lanches", icon: "croissant", budgetGroup: "lifestyle" },
    ],
  },
  {
    name: "Transporte",
    icon: "car",
    color: 11,
    budgetGroup: "essentials",
    children: [
      { name: "Combustível", icon: "fuel" },
      { name: "Uber e táxi", icon: "taxi" },
      { name: "Transporte público", icon: "bus" },
      { name: "Estacionamento e pedágio", icon: "parking" },
      { name: "Manutenção do veículo", icon: "cog" },
    ],
  },
  {
    name: "Saúde",
    icon: "health",
    color: 5,
    budgetGroup: "essentials",
    children: [
      { name: "Farmácia e remédios", icon: "pill" },
      { name: "Consultas e exames", icon: "stethoscope" },
      { name: "Plano de saúde", icon: "shieldPlus" },
      { name: "Academia", icon: "dumbbell", budgetGroup: "lifestyle" },
    ],
  },
  {
    name: "Educação",
    icon: "graduation",
    color: 2,
    budgetGroup: "essentials",
    children: [
      { name: "Cursos", icon: "book" },
      { name: "Material", icon: "pencil" },
      { name: "Mensalidade", icon: "school" },
    ],
  },
  {
    name: "Lazer",
    icon: "party",
    color: 3,
    budgetGroup: "lifestyle",
    children: [
      { name: "Viagens", icon: "plane" },
      { name: "Cinema e eventos", icon: "ticket" },
      { name: "Hobbies", icon: "gamepad" },
    ],
  },
  {
    name: "Compras",
    icon: "bag",
    color: 4,
    budgetGroup: "lifestyle",
    children: [
      { name: "Roupas", icon: "shirt" },
      { name: "Eletrônicos", icon: "smartphone" },
      { name: "Casa e decoração", icon: "sofa" },
    ],
  },
  {
    name: "Assinaturas e serviços",
    icon: "repeat",
    color: 10,
    budgetGroup: "lifestyle",
    children: [
      { name: "Streaming", icon: "tv" },
      { name: "Aplicativos", icon: "app" },
      { name: "Outros serviços", icon: "package" },
    ],
  },
  { name: "Cuidados pessoais", icon: "sparkles", color: 3, budgetGroup: "lifestyle" },
  { name: "Pets", icon: "paw", color: 7, budgetGroup: "lifestyle" },
  {
    name: "Impostos e taxas",
    icon: "landmark",
    color: 12,
    budgetGroup: "essentials",
    children: [
      { name: "Tarifas bancárias", icon: "receipt" },
      { name: "Impostos", icon: "file" },
      { name: "Juros e multas", icon: "percent" },
    ],
  },
  { name: "Presentes e doações", icon: "gift", color: 4, budgetGroup: "lifestyle" },
  { name: "Investimentos e reserva", icon: "piggy", color: 9, budgetGroup: "savings" },
  { name: "Outros", icon: "other", color: 12, budgetGroup: "lifestyle" },
]

export const DEFAULT_INCOME_CATEGORIES: DefaultCategory[] = [
  { name: "Salário", icon: "banknote", color: 9 },
  { name: "Freelance/autônomo", icon: "briefcase", color: 1 },
  { name: "Rendimentos", icon: "trendingUp", color: 10 },
  { name: "Reembolsos", icon: "refund", color: 11 },
  { name: "Presentes recebidos", icon: "gift", color: 4 },
  { name: "Outras receitas", icon: "coins", color: 8 },
]
