import { FinanceTabs } from "@/components/finance-tabs";
import { SuppliesProvider } from "@/components/supplies/provider";

/** «Мої фінанси»: План, Огляд, Категорії, Операції й Запаси — вкладки однієї сторінки. */
export default function FinanceLayout({ children }: { children: React.ReactNode }) {
  return (
    <SuppliesProvider>
      <FinanceTabs />
      {children}
    </SuppliesProvider>
  );
}
