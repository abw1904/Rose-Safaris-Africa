"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

type Props = {
  total: number;
  page: number;
  pageSize: number;
  range: string;
  sort: string;
  sortOptions?: { value: string; label: string }[];
};

const ranges = [
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
  ["90d", "Last 90 days"],
  ["ytd", "This year"],
  ["1y", "Last 12 months"],
  ["all", "All time"],
];

export default function AdminListControls({ total, page, pageSize, range, sort, sortOptions }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function update(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    next.set(key, value);
    next.set("page", "1");
    router.push(pathname + "?" + next.toString());
  }

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="admin-list-controls" aria-label="List controls">
      <div className="admin-list-control-group">
        <label>Date range<select value={range} onChange={(e) => update("range", e.target.value)}>
          {ranges.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select></label>
        <label>Sort by<select value={sort} onChange={(e) => update("sort", e.target.value)}>
          {(sortOptions ?? [
            { value: "newest", label: "Newest first" },
            { value: "oldest", label: "Oldest first" },
            { value: "status", label: "Status" },
            { value: "name", label: "Customer name" },
          ]).map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
        </select></label>
      </div>
      <div className="admin-list-pagination">
        <span>{total === 0 ? "No records" : "Showing " + start + "–" + end + " of " + total}</span>
        <button type="button" disabled={page <= 1} onClick={() => update("page", String(page - 1))}>Previous</button>
        <span>Page {page} of {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => update("page", String(page + 1))}>Next</button>
      </div>
    </div>
  );
}
