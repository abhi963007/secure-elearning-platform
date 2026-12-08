import type { ReactNode } from "react";
import { cn } from "../ui/cn";

export function Table({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-[var(--radius-panel)] border border-rule bg-surface", className)}>
      <table className="w-full min-w-[640px] border-collapse text-left text-[0.9375rem]">
        <thead>
          <tr className="border-b border-rule text-[0.8125rem] text-graphite">
            {head.map((h, i) => (
              <th key={i} scope="col" className="px-4 py-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn("px-4 py-3 align-middle", className)}>{children}</td>;
}
