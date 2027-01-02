import { ArrowsLeftRight, ListChecks, Bank, Car,ChartDonut, ChartLine, Calendar, CalendarDots, Compass, CreditCard, Heart, House, HandCoins, SquaresFour, Target, UserCircle, Sparkle, Storefront, Tag, Bed, CheckSquare, EnvelopeSimple, Gear, Gift, Image, Receipt, Scales, ShoppingBag, Users, UsersThree, Wallet, type Icon } from "@phosphor-icons/react";

export type NavLink = { href: string; label: string; icon: Icon; ai?: boolean };
export type NavGroup = { title: string; links: NavLink[] };

/** Sidebar sections, each under a small heading. */
export const NAV_GROUPS: NavGroup[] = [
  { title: "Overview", links: [
    { href: "/personal-finance", label: "Dashboard", icon: SquaresFour },
    { href: "/reports", label: "Reports", icon: ChartLine },
    { href: "/copilot", label: "Copilot", icon: Compass },
    { href: "/wedding-money", label: "Wedding Money", icon: Heart },
    { href: "/ai", label: "AI Expert", icon: Sparkle, ai: true },
  ] },
  { title: "Money", links: [
    { href: "/accounts", label: "Accounts", icon: Bank },
    { href: "/transactions", label: "Transactions", icon: ArrowsLeftRight },
    { href: "/budgets", label: "Budgets", icon: Target },
    { href: "/budget-planner", label: "Budget Planner", icon: UsersThree },
    { href: "/cards", label: "Credit Cards", icon: CreditCard },
  ] },
  { title: "Commitments", links: [
    { href: "/mandates", label: "Mandates", icon: CalendarDots },
    { href: "/emis", label: "EMIs", icon: Calendar },
    { href: "/owed", label: "Owed to Me", icon: HandCoins },
  ] },
  { title: "Investments", links: [
    { href: "/portfolio", label: "Portfolio", icon: ChartDonut },
  ] },
  { title: "Garage", links: [
    { href: "/vehicles", label: "Vehicles", icon: Car },
  ] },
  { title: "Brain Jogger", links: [
    { href: "/jogger", label: "Lists & Reminders", icon: ListChecks },
  ] },
  { title: "Setup", links: [
    { href: "/categories", label: "Categories", icon: Tag },
    { href: "/vendors", label: "Vendors", icon: Storefront },
    { href: "/profile", label: "About Me", icon: UserCircle },
  ] },
];

const HOUSEHOLD_GROUPS: NavGroup[] = [
  { title: "Overview", links: [{ href: "/household", label: "Dashboard", icon: SquaresFour }] },
  { title: "Home money", links: [
    { href: "/household/budgets", label: "Budgets", icon: Target },
    { href: "/household/bills", label: "Bills", icon: CalendarDots },
    { href: "/household/emis", label: "EMIs", icon: Calendar },
    { href: "/household/owed", label: "Owed to Us", icon: HandCoins },
  ] },
  { title: "Garage", links: [{ href: "/household/vehicles", label: "Vehicles", icon: Car }] },
];

const WEDDING_GROUPS: NavGroup[] = [
  { title: "Overview", links: [
    { href: "/wedding", label: "Dashboard", icon: SquaresFour },
    { href: "/wedding/ai-chat", label: "AI Chat", icon: Sparkle, ai: true },
  ] },
  { title: "Money", links: [
    { href: "/wedding/expenses", label: "Expenses", icon: Wallet },
    { href: "/wedding/splits", label: "Splits", icon: Scales },
    { href: "/wedding/vendors", label: "Vendors", icon: Storefront },
    { href: "/wedding/shopping", label: "Shopping", icon: ShoppingBag },
    { href: "/wedding/receipts", label: "Bill Attachments", icon: Receipt },
  ] },
  { title: "Planning", links: [
    { href: "/wedding/checklist", label: "Checklist", icon: CheckSquare },
    { href: "/wedding/guests", label: "Guests", icon: Users },
    { href: "/wedding/card-rsvp", label: "Card RSVP", icon: EnvelopeSimple },
    { href: "/wedding/hotels", label: "Hotels", icon: Bed },
    { href: "/wedding/gifts", label: "Gifts", icon: Gift },
    { href: "/wedding/inspiration", label: "Inspiration", icon: Image },
  ] },
  { title: "Setup", links: [{ href: "/wedding/settings", label: "Settings", icon: Gear }] },
];

/** A product space: its menu, its root page (active only on an exact match) and the tabs shown on a phone. */
export type SpaceKey = "personal" | "household" | "wedding";
export const SPACES: Record<SpaceKey, { groups: NavGroup[]; home: string; primary: string[]; icon: Icon }> = {
  personal: { groups: NAV_GROUPS, home: "/personal-finance", primary: ["/personal-finance", "/accounts", "/emis", "/transactions"], icon: UserCircle },
  household: { groups: HOUSEHOLD_GROUPS, home: "/household", primary: ["/household", "/household/budgets", "/household/bills", "/household/owed"], icon: House },
  wedding: { groups: WEDDING_GROUPS, home: "/wedding", primary: ["/wedding", "/wedding/expenses", "/wedding/checklist", "/wedding/guests"], icon: Heart },
};
