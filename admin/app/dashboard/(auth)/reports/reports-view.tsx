"use client";

import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig
} from "@/components/ui/chart";
import { formatBirr, formatNumber } from "@/lib/format";
import {
  useModuleReport,
  useSalesReport,
  useTopDrivers,
  useTopStores
} from "@/hooks/queries/use-reports";
import { ShoppingCartIcon, BanknoteIcon, PercentIcon } from "lucide-react";

const RANGE_PRESETS = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" }
];

function rangeFromDays(days: number): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 3600 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}

const chartConfig = {
  gross: { label: "Revenue", color: "var(--primary)" },
  commission: { label: "Commission", color: "var(--chart-2)" }
} satisfies ChartConfig;

export function ReportsView() {
  const [days, setDays] = useState("30");
  const range = useMemo(() => rangeFromDays(Number(days)), [days]);

  const sales = useSalesReport(range);
  const modules = useModuleReport(range);
  const topStores = useTopStores(range);
  const topDrivers = useTopDrivers(range);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="Revenue, commission and performance over time"
        actions={
          <Select value={days} onValueChange={setDays}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGE_PRESETS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Orders"
          value={formatNumber(sales.data?.totals.orders)}
          icon={ShoppingCartIcon}
          loading={sales.isLoading}
        />
        <StatCard
          label="Revenue"
          value={formatBirr(sales.data?.totals.gross)}
          icon={BanknoteIcon}
          loading={sales.isLoading}
        />
        <StatCard
          label="Commission"
          value={formatBirr(sales.data?.totals.commission)}
          icon={PercentIcon}
          loading={sales.isLoading}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Revenue &amp; commission</CardTitle>
        </CardHeader>
        <CardContent>
          {sales.isLoading ? (
            <Skeleton className="h-[280px] w-full" />
          ) : (
            <ChartContainer config={chartConfig} className="h-[280px] w-full">
              <AreaChart data={sales.data?.series ?? []} margin={{ left: 12, right: 12 }}>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="day"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  tickFormatter={(v: string) => v.slice(5)}
                />
                <YAxis tickLine={false} axisLine={false} width={48} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Area
                  dataKey="gross"
                  type="monotone"
                  fill="var(--color-gross)"
                  fillOpacity={0.15}
                  stroke="var(--color-gross)"
                />
                <Area
                  dataKey="commission"
                  type="monotone"
                  fill="var(--color-commission)"
                  fillOpacity={0.15}
                  stroke="var(--color-commission)"
                />
              </AreaChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <ReportTable
          title="By module"
          loading={modules.isLoading}
          headers={["Module", "Orders", "Revenue", "Commission"]}
          rows={(modules.data ?? []).map((m) => [
            m.module_name ?? `#${m.module_id ?? "—"}`,
            formatNumber(m.orders),
            formatBirr(m.gross),
            formatBirr(m.commission)
          ])}
        />
        <ReportTable
          title="Top stores"
          loading={topStores.isLoading}
          headers={["Store", "Orders", "Revenue"]}
          rows={(topStores.data ?? []).map((s) => [
            s.store_name ?? `#${s.store_id ?? "—"}`,
            formatNumber(s.orders),
            formatBirr(s.gross)
          ])}
        />
      </div>

      <ReportTable
        title="Top drivers"
        loading={topDrivers.isLoading}
        headers={["Driver", "Deliveries", "Earned"]}
        rows={(topDrivers.data ?? []).map((d) => [
          d.name ?? `#${d.delivery_man_id ?? "—"}`,
          formatNumber(d.deliveries),
          formatBirr(d.earned)
        ])}
      />
    </div>
  );
}

function ReportTable({
  title,
  headers,
  rows,
  loading
}: {
  title: string;
  headers: string[];
  rows: React.ReactNode[][];
  loading?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {headers.map((h, i) => (
                <TableHead key={h} className={i === 0 ? "" : "text-right"}>
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 4 }).map((_, r) => (
                <TableRow key={r}>
                  {headers.map((_h, c) => (
                    <TableCell key={c}>
                      <Skeleton className="h-5 w-full max-w-[120px]" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : rows.length ? (
              rows.map((row, r) => (
                <TableRow key={r}>
                  {row.map((cell, c) => (
                    <TableCell key={c} className={c === 0 ? "font-medium" : "text-right"}>
                      {cell}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={headers.length} className="text-muted-foreground h-20 text-center">
                  No data for this range.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
