"use client";

import { Area, AreaChart, Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const colors = ["#7c5cff", "#5b7cff", "#38bdf8", "#22d3ee", "#34d399", "#e879f9"];
type Point = { name: string; value: number };

const tooltip = (
  <Tooltip cursor={{ fill: "rgb(124 92 255 / 10%)" }}
    contentStyle={{ background: "var(--card)", border: "1px solid rgb(124 92 255 / 40%)", borderRadius: 12, color: "var(--foreground)" }}
    itemStyle={{ color: "var(--foreground)" }} />
);
const axis = { stroke: "var(--muted-foreground)", fontSize: 12, tickLine: false, axisLine: false } as const;

export function Bars({ data }: { data: Point[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data}>
        <XAxis dataKey="name" {...axis} />
        <YAxis allowDecimals={false} width={28} {...axis} />
        {tooltip}
        <Bar dataKey="value" radius={[8, 8, 0, 0]}>
          {data.map((d, i) => <Cell key={d.name} fill={colors[i % colors.length]} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Trend({ data }: { data: Point[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={data}>
        <defs>
          <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7c5cff" stopOpacity={0.6} />
            <stop offset="100%" stopColor="#7c5cff" stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis dataKey="name" {...axis} />
        <YAxis allowDecimals={false} width={28} {...axis} />
        {tooltip}
        <Area dataKey="value" stroke="#8b6dff" strokeWidth={2} fill="url(#fill)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}
