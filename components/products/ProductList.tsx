'use client';

/* eslint-disable react-hooks/set-state-in-effect */

import React, { useEffect, useMemo, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { QuotationRootState } from '@/store';
import {
	addProduct,
	deleteProduct,
	findGlobalSeriesById,
	getAvailableGlobalSeriesForProduct,
	GlobalSeries,
	Product,
	ProductSeries,
	updateProduct,
} from '@/store/slices/products';
import ProductCard from './ProductCard';
import { ProductCatalogSkeletonBoundary } from './ProductCatalogSkeleton';
import { useProductCatalogLoadState } from './ProductCatalogLoadState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { Plus, Search, Trash2, X, Layers } from 'lucide-react';
import { GlobalSeriesManager } from './GlobalSeriesManager';

type ProductPanelMode = 'idle' | 'view' | 'edit' | 'create';
type SeriesFilter = 'all' | string;
type ProductSort =
	| 'name-az'
	| 'recently-updated'
	| 'highest-premium'
	| 'lowest-premium';

const generateId = () => Math.random().toString(36).substr(2, 9);

export default function ProductList() {
	const { isInitialLoading } = useProductCatalogLoadState();
	const products = useSelector(
		(state: QuotationRootState): Product[] => state.products.products as Product[]
	);
	const globalSeries = useSelector(
		(state: QuotationRootState): GlobalSeries[] => state.products.globalSeries as GlobalSeries[]
	);
	const dispatch = useDispatch();
	const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
	const [mode, setMode] = useState<ProductPanelMode>('idle');
	const [searchQuery, setSearchQuery] = useState('');
	const [seriesFilter, setSeriesFilter] = useState<SeriesFilter>('all');
	const [sortBy, setSortBy] = useState<ProductSort>('name-az');
	const [seriesManagerOpen, setSeriesManagerOpen] = useState(false);

	const activeSeries = useMemo(
		() =>
			[...globalSeries]
				.filter(series => series.isActive)
				.sort((a, b) => a.sortOrder - b.sortOrder),
		[globalSeries]
	);

	const visibleProducts = useMemo(() => {
		const normalizedSearch = searchQuery.trim().toLowerCase();

		const matchesSearch = (product: Product) => {
			if (!normalizedSearch) {
				return true;
			}

			return (
				product.name.toLowerCase().includes(normalizedSearch) ||
				product.series.some(series =>
					series.name.toLowerCase().includes(normalizedSearch)
				)
			);
		};

		const matchesSeries = (product: Product) => {
			if (seriesFilter === 'all') {
				return true;
			}

			const selectedSeries = activeSeries.find(series => series.id === seriesFilter);
			const selectedName = selectedSeries?.name.trim().toLowerCase();

			return product.series.some(series => {
				const seriesName = series.name.trim().toLowerCase();

				return (
					series.globalSeriesId === seriesFilter ||
					(Boolean(selectedName) && seriesName === selectedName)
				);
			});
		};

		const premiumPrice = (product: Product) => {
			const premium = product.series.find(
				series =>
					series.globalSeriesId === 'premium' ||
					series.name.trim().toLowerCase() === 'premium'
			);

			return premium?.pricePerSqft ?? 0;
		};

		return products
			.filter(product => matchesSearch(product) && matchesSeries(product))
			.sort((a, b) => {
				switch (sortBy) {
					case 'recently-updated':
						return (
							new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
						);
					case 'highest-premium':
						return premiumPrice(b) - premiumPrice(a);
					case 'lowest-premium':
						return premiumPrice(a) - premiumPrice(b);
					case 'name-az':
					default:
						return a.name.localeCompare(b.name);
				}
			});
	}, [activeSeries, products, searchQuery, seriesFilter, sortBy]);

	const selectedProduct = selectedProductId
		? products.find(product => product.id === selectedProductId) ?? null
		: null;
	const panelOpen =
		mode === 'create' || (mode !== 'idle' && Boolean(selectedProduct));

	const handleAddProduct = () => {
		setSelectedProductId(null);
		setMode('create');
	};

	const handleViewProduct = (id: string) => {
		setSelectedProductId(id);
		setMode('view');
	};

	const handleEditProduct = (id: string) => {
		setSelectedProductId(id);
		setMode('edit');
	};

	const handleDeleteProduct = (id: string) => {
		if (window.confirm('Are you sure you want to delete this product?')) {
			dispatch(deleteProduct(id));
			if (selectedProductId === id) {
				setSelectedProductId(null);
				setMode('idle');
			}
			return true;
		}

		return false;
	};

	const handleSaved = (productId: string) => {
		setSelectedProductId(productId);
		setMode('view');
	};

	const handleClosePanel = () => {
		setSelectedProductId(null);
		setMode('idle');
	};

	return (
		<ProductCatalogSkeletonBoundary loading={isInitialLoading}>
		<div
			className={`h-full flex flex-col gap-4 ${
				panelOpen ? 'lg:flex-row' : ''
			}`}
		>
			<GlobalSeriesManager
				open={seriesManagerOpen}
				onOpenChange={setSeriesManagerOpen}
			/>

			<section
				className={`w-full min-h-0 flex flex-col gap-4 ${
					panelOpen ? 'lg:basis-2/5 xl:basis-1/3 shrink-0' : 'flex-1'
				}`}
			>
				<div className="flex flex-wrap items-end justify-between gap-4 rounded-lg border border-border bg-card p-4">
					<div>
						<h1 className="text-2xl font-bold text-foreground">Products</h1>
						<p className="text-sm text-muted-foreground">
							Manage generic products and their series definitions.
						</p>
					</div>
					<div
						className={`flex gap-3 ${
							panelOpen
								? 'w-full flex-col'
								: 'flex-1 flex-wrap items-end justify-end'
						}`}
					>
						<div className={`relative ${panelOpen ? 'w-full' : 'w-full md:w-64'}`}>
							<Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
							<Input
								value={searchQuery}
								onChange={event => setSearchQuery(event.target.value)}
								placeholder="Search products or series"
								className="h-9 pl-9"
							/>
						</div>
						<div
							className={`grid gap-3 ${
								panelOpen
									? 'grid-cols-2'
									: 'grid-cols-1 sm:grid-cols-2'
							}`}
						>
							<Select value={seriesFilter} onValueChange={setSeriesFilter}>
								<SelectTrigger className="h-9 w-full">
									<SelectValue placeholder="Series" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="all">All Series</SelectItem>
									{activeSeries.map(series => (
										<SelectItem key={series.id} value={series.id}>
											{series.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<Select
								value={sortBy}
								onValueChange={value => setSortBy(value as ProductSort)}
							>
								<SelectTrigger className="h-9 w-full">
									<SelectValue placeholder="Sort" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="name-az">Name A-Z</SelectItem>
									<SelectItem value="recently-updated">
										Recently Updated
									</SelectItem>
									<SelectItem value="highest-premium">
										Highest Premium Price
									</SelectItem>
									<SelectItem value="lowest-premium">
										Lowest Premium Price
									</SelectItem>
								</SelectContent>
							</Select>
						</div>
						<Button
							variant="outline"
							onClick={() => setSeriesManagerOpen(true)}
							className="h-9"
						>
							<Layers className="w-4 h-4" />
							Manage Series
						</Button>
						<Button onClick={handleAddProduct} className="h-9">
							<Plus className="w-4 h-4" />
							Add Product
						</Button>
					</div>
				</div>

				<div
					data-product-catalog-scroll
					className="flex-1 overflow-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
				>
					{products.length === 0 ? (
						<div className="h-full flex flex-col items-center justify-center text-muted-foreground border-2 border-dashed border-border rounded-lg bg-card p-4">
							<PackageIcon className="w-12 h-12 mb-3 text-primary/40" />
							<p className="font-medium text-foreground">
								No products available.
							</p>
							<p className="text-sm mb-4 text-center">
								Click &quot;Add Product&quot; to create your first product template.
							</p>
							<Button onClick={handleAddProduct} variant="outline">
								Create a Product
							</Button>
						</div>
					) : visibleProducts.length === 0 ? (
						<div className="h-full flex flex-col items-center justify-center text-muted-foreground border-2 border-dashed border-border rounded-lg bg-card p-4">
							<PackageIcon className="w-12 h-12 mb-3 text-primary/40" />
							<p className="font-medium text-foreground">
								No matching products.
							</p>
							<p className="text-sm text-center">
								Adjust search, filter, or sort to find a product.
							</p>
						</div>
					) : (
						<div
							className={`grid gap-4 pb-12 ${
								panelOpen
									? 'grid-cols-1'
									: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
							}`}
						>
							{visibleProducts.map(product => (
								<ProductCard
									key={product.id}
									product={product}
									isSelected={selectedProductId === product.id}
									onView={() => handleViewProduct(product.id)}
									onEdit={() => handleEditProduct(product.id)}
									onDelete={() => handleDeleteProduct(product.id)}
								/>
							))}
						</div>
					)}
				</div>
			</section>

			{panelOpen && (
				<section className="flex-1 min-w-0 min-h-0">
					<ProductDetailPanel
						mode={mode}
						product={selectedProduct}
						globalSeries={globalSeries}
						onModeChange={setMode}
						onSaved={handleSaved}
						onDelete={handleDeleteProduct}
						onClose={handleClosePanel}
					/>
				</section>
			)}
		</div>
		</ProductCatalogSkeletonBoundary>
	);
}

interface ProductDetailPanelProps {
	mode: ProductPanelMode;
	product: Product | null;
	globalSeries: GlobalSeries[];
	onModeChange: (mode: ProductPanelMode) => void;
	onSaved: (productId: string) => void;
	onDelete: (id: string) => boolean;
	onClose: () => void;
}

function ProductDetailPanel({
	mode,
	product,
	globalSeries,
	onModeChange,
	onSaved,
	onDelete,
	onClose,
}: ProductDetailPanelProps) {
	const dispatch = useDispatch();
	const [name, setName] = useState('');
	const [seriesList, setSeriesList] = useState<ProductSeries[]>([]);

	const isCreate = mode === 'create';
	const isEdit = mode === 'edit';
	const isFormMode = isCreate || isEdit;

	useEffect(() => {
		if (isEdit && product) {
			setName(product.name);
			setSeriesList(product.series.map(series => ({ ...series })));
			return;
		}

		if (isCreate) {
			setName('');
			setSeriesList([]);
		}
	}, [isCreate, isEdit, product]);

	const handleAddSeries = () => {
		setSeriesList(current => [
			...current,
			{
				id: generateId(),
				globalSeriesId: '',
				name: '',
				description: '',
				pricePerSqft: 0,
				note: '',
			},
		]);
	};

	const handleRemoveSeries = (id: string) => {
		setSeriesList(current => current.filter(series => series.id !== id));
	};

	const handleSeriesChange = (
		id: string,
		field: keyof ProductSeries,
		value: string | number
	) => {
		setSeriesList(current =>
			current.map(series =>
				series.id === id ? { ...series, [field]: value } : series
			)
		);
	};

	const handleGlobalSeriesChange = (id: string, globalSeriesId: string) => {
		const selected = findGlobalSeriesById(globalSeriesId, globalSeries);
		if (!selected) {
			return;
		}

		setSeriesList(current =>
			current.map(series =>
				series.id === id
					? {
							...series,
							globalSeriesId: selected.id,
							name: selected.name,
						}
					: series
			)
		);
	};

	const handleCancel = () => {
		onClose();
	};

	const handleSave = () => {
		if (!name.trim()) {
			alert('Product Name is required.');
			return;
		}

		if (seriesList.some(series => !series.globalSeriesId || !series.name.trim())) {
			alert('All series must be selected from the global series list.');
			return;
		}

		const uniqueSeriesIds = new Set(
			seriesList.map(series => series.globalSeriesId)
		);
		if (uniqueSeriesIds.size !== seriesList.length) {
			alert('Duplicate global series are not allowed in the same product.');
			return;
		}

		const now = new Date().toISOString();

		if (isEdit && product) {
			const updatedProduct: Product = {
				id: product.id,
				name: name.trim(),
				series: seriesList,
				createdAt: product.createdAt,
				updatedAt: now,
			};
			dispatch(updateProduct(updatedProduct));
			onSaved(updatedProduct.id);
			return;
		}

		const newProduct: Product = {
			id: generateId(),
			name: name.trim(),
			series: seriesList,
			createdAt: now,
			updatedAt: now,
		};
		dispatch(addProduct(newProduct));
		onSaved(newProduct.id);
	};

	const handleDeleteFromPanel = () => {
		if (!product) {
			return;
		}

		if (onDelete(product.id)) {
			onClose();
		}
	};

	const panelTitle = isCreate ? 'New Product' : product?.name ?? 'Product Detail';
	const modeLabel = isCreate ? 'Create' : isEdit ? 'Edit' : 'View';

	return (
		<Card className="h-full min-h-96 flex flex-col overflow-hidden">
			<CardHeader className="border-b border-border bg-muted/20 p-4">
				<div className="flex flex-wrap items-start justify-between gap-4">
					<div>
						<CardTitle className="text-xl text-foreground">
							{panelTitle}
						</CardTitle>
						<p className="text-sm text-muted-foreground">
							{modeLabel} product catalog details
						</p>
					</div>
					<div className="flex items-center gap-3">
						<span className="rounded-md border border-border bg-card px-3 py-1 text-sm text-muted-foreground">
							{modeLabel}
						</span>
						{mode === 'view' && product && (
							<Button
								variant="outline"
								size="sm"
								className="h-9"
								onClick={() => onModeChange('edit')}
							>
								Edit
							</Button>
						)}
						<Button
							variant="ghost"
							size="icon"
							className="h-8 w-8"
							onClick={onClose}
							aria-label="Close product panel"
							title="Close"
						>
							<X className="h-4 w-4" />
						</Button>
					</div>
				</div>
			</CardHeader>

			{isFormMode ? (
				<>
					<CardContent className="flex-1 overflow-auto p-4 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
						<div className="space-y-4">
							<div className="rounded-lg border border-border bg-card p-4">
								<div className="space-y-2">
									<Label htmlFor="productName">
										Product Name <span className="text-destructive">*</span>
									</Label>
									<Input
										id="productName"
										placeholder="e.g. Hanging Cabinet"
										value={name}
										onChange={event => setName(event.target.value)}
										className="h-9"
									/>
									<p className="text-xs text-muted-foreground">
										This product name is used when selecting quotation items.
									</p>
								</div>
							</div>

							<div className="rounded-lg border border-border bg-card p-4">
								<div className="flex flex-wrap items-center justify-between gap-4">
									<div>
										<h3 className="font-semibold text-foreground">
											Product Series
										</h3>
										<p className="text-sm text-muted-foreground">
											Define reusable series, rates, descriptions, and notes.
										</p>
									</div>
									<Button
										onClick={handleAddSeries}
										size="sm"
										className="h-9"
									>
										<Plus className="w-4 h-4" />
										Add Series
									</Button>
								</div>
							</div>

							{seriesList.length === 0 ? (
								<div className="rounded-lg border border-dashed border-border bg-card p-6 text-center text-muted-foreground">
									No series defined yet. Click Add Series to create one.
								</div>
							) : (
								<div className="space-y-4">
									{seriesList.map((series, index) => (
										<div
											key={series.id}
											className="rounded-lg border border-border bg-card p-4"
										>
											<div className="flex items-center justify-between gap-4">
												<div>
													<h4 className="font-semibold text-foreground">
														Series {index + 1}
													</h4>
													<p className="text-sm text-muted-foreground">
														Controlled global series definition
													</p>
												</div>
												<Button
													variant="ghost"
													size="icon"
													className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
													onClick={() => handleRemoveSeries(series.id)}
													title="Remove series"
												>
													<Trash2 className="w-4 h-4" />
												</Button>
											</div>

											<div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
												<div className="space-y-2">
													<Label>
														Global Series{' '}
														<span className="text-destructive">*</span>
													</Label>
													<Select
														value={series.globalSeriesId || undefined}
														onValueChange={value =>
															handleGlobalSeriesChange(series.id, value)
														}
													>
														<SelectTrigger className="h-9 w-full">
															<SelectValue placeholder="Select global series" />
														</SelectTrigger>
														<SelectContent>
															{getAvailableGlobalSeriesForProduct(
																seriesList,
																globalSeries,
																series.globalSeriesId
															).map(item => (
																<SelectItem key={item.id} value={item.id}>
																	{item.name}
																</SelectItem>
															))}
														</SelectContent>
													</Select>
												</div>

												<div className="space-y-2">
													<Label>Price per Unit / Sqft (BDT)</Label>
													<Input
														type="number"
														placeholder="0.00"
														value={series.pricePerSqft || ''}
														onChange={event =>
															handleSeriesChange(
																series.id,
																'pricePerSqft',
																parseFloat(event.target.value) || 0
															)
														}
														className="h-9"
													/>
												</div>

												<div className="md:col-span-2 space-y-2">
													<Label>Description / Specifications</Label>
													<RichTextEditor
														value={series.description}
														onChange={(value: string) =>
															handleSeriesChange(
																series.id,
																'description',
																value
															)
														}
														placeholder="Enter detailed specifications..."
													/>
												</div>

												<div className="md:col-span-2 space-y-2">
													<Label>Note</Label>
													<Input
														placeholder="Optional quotation note"
														value={series.note || ''}
														onChange={event =>
															handleSeriesChange(
																series.id,
																'note',
																event.target.value
															)
														}
														className="h-9"
													/>
												</div>
											</div>
										</div>
									))}
								</div>
							)}
						</div>
					</CardContent>

					<div className="border-t border-border bg-card p-4 flex flex-wrap justify-between gap-4">
						<div>
							{isEdit && product && (
								<Button
									variant="destructive"
									onClick={handleDeleteFromPanel}
								>
									Delete
								</Button>
							)}
						</div>
						<div className="flex gap-3">
							<Button variant="outline" onClick={handleCancel}>
								Cancel
							</Button>
							<Button onClick={handleSave}>
								{isCreate ? 'Create Product' : 'Save Changes'}
							</Button>
						</div>
					</div>
				</>
			) : product ? (
				<CardContent className="flex-1 overflow-auto p-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
					<div className="border-b border-border p-4">
						<div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
							<span>
								Created: {new Date(product.createdAt).toLocaleDateString()}
							</span>
							<span>
								Updated: {new Date(product.updatedAt).toLocaleDateString()}
							</span>
						</div>
					</div>
					<table className="w-full border-collapse text-sm">
						<thead className="bg-muted/50 text-muted-foreground">
							<tr className="border-b border-border">
								<th className="p-4 text-left font-medium">Series</th>
								<th className="p-4 text-left font-medium">Rate</th>
								<th className="p-4 text-left font-medium">Description</th>
								<th className="p-4 text-left font-medium">Note</th>
							</tr>
						</thead>
						<tbody>
							{product.series.length > 0 ? (
								product.series.map(series => (
									<tr
										key={series.id}
										className="border-b border-border align-top last:border-b-0"
									>
										<td className="p-4 font-medium text-foreground">
											{series.name}
										</td>
										<td className="p-4 text-primary font-bold font-mono whitespace-nowrap">
											BDT {series.pricePerSqft.toLocaleString()}
										</td>
										<td className="p-4 text-foreground">
											{series.description ? (
												<div
													className="prose prose-sm dark:prose-invert max-w-none text-foreground [&_p]:my-0 [&_ul]:my-0 [&_ol]:my-0 [&_li]:my-1 [&_li]:border-l [&_li]:border-border [&_li]:pl-2"
													dangerouslySetInnerHTML={{
														__html: series.description.replace(/&nbsp;/g, ' '),
													}}
												/>
											) : (
												<span className="text-muted-foreground italic">
													No description provided
												</span>
											)}
										</td>
										<td className="p-4 text-muted-foreground">
											{series.note || (
												<span className="italic">No note provided</span>
											)}
										</td>
									</tr>
								))
							) : (
								<tr>
									<td
										colSpan={4}
										className="p-6 text-center text-muted-foreground"
									>
										No series added yet.
									</td>
								</tr>
							)}
						</tbody>
					</table>
				</CardContent>
			) : null}
		</Card>
	);
}

function PackageIcon(props: React.SVGProps<SVGSVGElement>) {
	return (
		<svg
			{...props}
			xmlns="http://www.w3.org/2000/svg"
			width="24"
			height="24"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<line x1="16.5" y1="9.4" x2="7.5" y2="4.21" />
			<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
			<polyline points="3.27 6.96 12 12.01 20.73 6.96" />
			<line x1="12" y1="22.08" x2="12" y2="12" />
		</svg>
	);
}
