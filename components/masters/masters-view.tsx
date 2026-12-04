"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BillTypesTab, CategoriesTab, ContractorsTab, DriversTab, SitesTab, StaffTab } from "./master-tabs";
import type { MastersData } from "./types";
import { UsersTab } from "./users-tab";

const TABS = [
  { value: "bill-types", label: "Bill Types" },
  { value: "categories", label: "Categories" },
  { value: "sites", label: "Sites / Projects" },
  { value: "staff", label: "Engineers & Staff" },
  { value: "contractors", label: "Contractors" },
  { value: "drivers", label: "Drivers" },
  { value: "users", label: "Users", adminOnly: true },
] as const;

type TabValue = (typeof TABS)[number]["value"];

export function MastersView({ data, currentUserId }: { data: MastersData; currentUserId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const tabs = TABS.filter((t) => !("adminOnly" in t) || data.users !== null);
  const requested = searchParams.get("tab");
  const tab: TabValue = tabs.some((t) => t.value === requested) ? (requested as TabValue) : "bill-types";

  function onTabChange(value: string) {
    const params = new URLSearchParams(searchParams);
    params.set("tab", value);
    router.replace(`${pathname}?${params}`, { scroll: false });
  }

  return (
    <Tabs value={tab} onValueChange={onTabChange} className="gap-4">
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <TabsList>
          {tabs.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>

      <TabsContent value="bill-types">
        <BillTypesTab billTypes={data.billTypes} categories={data.categories} />
      </TabsContent>
      <TabsContent value="categories">
        <CategoriesTab categories={data.categories} billTypes={data.billTypes} />
      </TabsContent>
      <TabsContent value="sites">
        <SitesTab sites={data.sites} staff={data.staff} />
      </TabsContent>
      <TabsContent value="staff">
        <StaffTab staff={data.staff} />
      </TabsContent>
      <TabsContent value="contractors">
        <ContractorsTab contractors={data.contractors} />
      </TabsContent>
      <TabsContent value="drivers">
        <DriversTab drivers={data.drivers} />
      </TabsContent>
      {data.users && (
        <TabsContent value="users">
          <UsersTab users={data.users} currentUserId={currentUserId} />
        </TabsContent>
      )}
    </Tabs>
  );
}
