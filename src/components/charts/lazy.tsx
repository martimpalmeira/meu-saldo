"use client"

import dynamic from "next/dynamic"
import { Skeleton } from "@/components/ui/skeleton"

/*
 * Recharts stays out of the initial bundle (spec 10): each chart is loaded when its section
 * renders, with a skeleton of the same size meanwhile.
 */

export const CategoryDonut = dynamic(() => import("./charts").then((m) => m.CategoryDonut), {
  ssr: false,
  loading: () => <Skeleton className="h-44 w-full rounded-xl" />,
})

export const EvolutionChart = dynamic(() => import("./charts").then((m) => m.EvolutionChart), {
  ssr: false,
  loading: () => <Skeleton className="h-72 w-full rounded-xl" />,
})

export const PaceChart = dynamic(() => import("./charts").then((m) => m.PaceChart), {
  ssr: false,
  loading: () => <Skeleton className="h-64 w-full rounded-xl" />,
})

export const StackedColumns = dynamic(() => import("./charts").then((m) => m.StackedColumns), {
  ssr: false,
  loading: () => <Skeleton className="h-60 w-full rounded-xl" />,
})

export type { DonutSlice, EvolutionPoint, PacePoint, StackSeries } from "./charts"
