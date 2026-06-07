'use client';

import { Skeleton } from 'boneyard-js/react';
import { Layers, Plus, Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Product } from '@/store/slices/products';
import ProductCard from './ProductCard';
import './bones/registry';

interface ProductCatalogSkeletonBoundaryProps {
	loading: boolean;
	children: ReactNode;
}

const fixtureProducts: Product[] = [
	{
		id: 'fixture-hanging-cabinet',
		name: 'Hanging Cabinet',
		createdAt: '2026-06-01T00:00:00.000Z',
		updatedAt: '2026-06-04T00:00:00.000Z',
		series: [
			{
				id: 'fixture-hanging-premium',
				globalSeriesId: 'premium',
				name: 'Premium',
				description: '',
				pricePerSqft: 2450,
			},
			{
				id: 'fixture-hanging-standard',
				globalSeriesId: 'standard',
				name: 'Standard',
				description: '',
				pricePerSqft: 2100,
			},
			{
				id: 'fixture-hanging-economy',
				globalSeriesId: 'economy',
				name: 'Economy',
				description: '',
				pricePerSqft: 1800,
			},
		],
	},
	{
		id: 'fixture-front-shutter',
		name: 'Front Shutter',
		createdAt: '2026-06-01T00:00:00.000Z',
		updatedAt: '2026-06-04T00:00:00.000Z',
		series: [
			{
				id: 'fixture-shutter-premium',
				globalSeriesId: 'premium',
				name: 'Premium',
				description: '',
				pricePerSqft: 2250,
			},
			{
				id: 'fixture-shutter-standard',
				globalSeriesId: 'standard',
				name: 'Standard',
				description: '',
				pricePerSqft: 1850,
			},
		],
	},
	{
		id: 'fixture-lower-modular-cabinet',
		name: 'Lower Modular Cabinet',
		createdAt: '2026-06-01T00:00:00.000Z',
		updatedAt: '2026-06-04T00:00:00.000Z',
		series: [
			{
				id: 'fixture-lower-premium',
				globalSeriesId: 'premium',
				name: 'Premium',
				description: '',
				pricePerSqft: 2650,
			},
			{
				id: 'fixture-lower-standard',
				globalSeriesId: 'standard',
				name: 'Standard',
				description: '',
				pricePerSqft: 2300,
			},
			{
				id: 'fixture-lower-super-economy',
				globalSeriesId: 'super-economy',
				name: 'Super Economy',
				description: '',
				pricePerSqft: 1650,
			},
		],
	},
	{
		id: 'fixture-dressing-unit',
		name: 'Dressing Unit',
		createdAt: '2026-06-01T00:00:00.000Z',
		updatedAt: '2026-06-04T00:00:00.000Z',
		series: [
			{
				id: 'fixture-dressing-premium',
				globalSeriesId: 'premium',
				name: 'Premium',
				description: '',
				pricePerSqft: 2550,
			},
			{
				id: 'fixture-dressing-economy',
				globalSeriesId: 'economy',
				name: 'Economy',
				description: '',
				pricePerSqft: 1750,
			},
		],
	},
];

function ProductCatalogSkeletonFixture() {
	return (
		<div className="h-full flex flex-col gap-4">
			<section className="w-full min-h-0 flex flex-col gap-4 flex-1">
				<div className="flex flex-wrap items-end justify-between gap-4 rounded-lg border border-border bg-card p-4">
					<div>
						<h1 className="text-2xl font-bold text-foreground">Products</h1>
						<p className="text-sm text-muted-foreground">
							Manage generic products and their series definitions.
						</p>
					</div>
					<div className="flex flex-1 flex-wrap items-end justify-end gap-3">
						<div className="relative w-full md:w-64">
							<Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
							<Input
								readOnly
								placeholder="Search products or series"
								className="h-9 pl-9"
							/>
						</div>
						<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<Button
								type="button"
								variant="outline"
								className="h-9 justify-between px-3 font-normal text-muted-foreground"
							>
								All Series
							</Button>
							<Button
								type="button"
								variant="outline"
								className="h-9 justify-between px-3 font-normal text-muted-foreground"
							>
								Name A-Z
							</Button>
						</div>
						<Button type="button" variant="outline" className="h-9">
							<Layers className="h-4 w-4" />
							Manage Series
						</Button>
						<Button type="button" className="h-9">
							<Plus className="h-4 w-4" />
							Add Product
						</Button>
					</div>
				</div>

				<div className="flex-1 overflow-hidden">
					<div className="grid grid-cols-1 gap-4 pb-12 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
						{fixtureProducts.map(product => (
							<ProductCard
								key={product.id}
								product={product}
								onView={() => undefined}
								onEdit={() => undefined}
								onDelete={() => undefined}
							/>
						))}
					</div>
				</div>
			</section>
		</div>
	);
}

function ProductCatalogSkeletonFallback() {
	return (
		<div aria-hidden="true" className="h-full invisible pointer-events-none">
			<ProductCatalogSkeletonFixture />
		</div>
	);
}

export function ProductCatalogSkeletonBoundary({
	loading,
	children,
}: ProductCatalogSkeletonBoundaryProps) {
	return (
		<>
			<style>
				{`
					[data-boneyard="product-catalog"] > [data-boneyard-content="true"] {
						display: flex;
						flex-direction: column;
						min-height: 0;
						height: 100%;
						width: 100%;
					}

					[data-boneyard="product-catalog"] > [data-boneyard-overlay="true"] {
						pointer-events: none;
					}
				`}
			</style>
			<Skeleton
				name="product-catalog"
				loading={loading}
				className="h-full min-h-0 w-full"
				animate="shimmer"
				stagger={20}
				transition={180}
				fixture={<ProductCatalogSkeletonFixture />}
				fallback={<ProductCatalogSkeletonFallback />}
				snapshotConfig={{
					excludeSelectors: ['svg'],
					leafTags: ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'tr'],
				}}
			>
				{children}
			</Skeleton>
		</>
	);
}
