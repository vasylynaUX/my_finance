import { FinanceTabs } from "@/components/finance-tabs";

/** «Мої фінанси»: План, Огляд, Категорії й Операції — вкладки однієї сторінки. */
export default function FinanceLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <FinanceTabs />
      {children}
    </>
  );
}
