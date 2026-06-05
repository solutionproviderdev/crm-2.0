'use client';

/* eslint-disable react-hooks/set-state-in-effect */

import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { QuotationRootState } from '@/store';
import {
	addProduct,
	updateProduct,
	GlobalSeries,
	Product,
	ProductSeries,
	findGlobalSeriesById,
	getAvailableGlobalSeriesForProduct,
} from '@/store/slices/products';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogFooter,
	DialogDescription,
} from '@/components/ui/dialog';
import { Plus, Trash2 } from 'lucide-react';
import { RichTextEditor } from '@/components/ui/rich-text-editor';

interface ProductFormModalProps {
	isOpen: boolean;
	onClose: () => void;
	editingProductId: string | null;
}

const generateId = () => Math.random().toString(36).substr(2, 9);

export default function ProductFormModal({
	isOpen,
	onClose,
	editingProductId,
}: ProductFormModalProps) {
	const dispatch = useDispatch();
	const products = useSelector((state: QuotationRootState) => state.products.products as Product[]);
	const globalSeries = useSelector(
		(state: QuotationRootState) => state.products.globalSeries as GlobalSeries[],
	);

	const [name, setName] = useState('');
	const [seriesList, setSeriesList] = useState<ProductSeries[]>([]);

	// Initialize form if editing
	useEffect(() => {
		if (editingProductId && isOpen) {
			const productToEdit = products.find(
				(p: Product) => p.id === editingProductId,
			);
			if (productToEdit) {
				setName(productToEdit.name);
				setSeriesList([...productToEdit.series]);
			}
		} else {
			// Reset form
			setName('');
			setSeriesList([]);
		}
	}, [editingProductId, isOpen, products]);

	const handleAddSeries = () => {
		setSeriesList([
			...seriesList,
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
		setSeriesList(seriesList.filter(s => s.id !== id));
	};

	const handleSeriesChange = (
		id: string,
		field: keyof ProductSeries,
		value: string | number,
	) => {
		setSeriesList(
			seriesList.map(s => (s.id === id ? { ...s, [field]: value } : s)),
		);
	};

	const handleGlobalSeriesChange = (id: string, globalSeriesId: string) => {
		const selected = findGlobalSeriesById(globalSeriesId, globalSeries);
		if (!selected) return;

		setSeriesList(
			seriesList.map(series =>
				series.id === id
					? {
							...series,
							globalSeriesId: selected.id,
							name: selected.name,
						}
					: series,
			),
		);
	};

	const handleSave = () => {
		if (!name.trim()) {
			alert('Product Name is required.');
			return;
		}

		// Ensure all series have names
		if (seriesList.some(s => !s.globalSeriesId || !s.name.trim())) {
			alert('All series must be selected from the global series list.');
			return;
		}

		const uniqueSeriesIds = new Set(seriesList.map(s => s.globalSeriesId));
		if (uniqueSeriesIds.size !== seriesList.length) {
			alert('Duplicate global series are not allowed in the same product.');
			return;
		}

		const now = new Date().toISOString();

		if (editingProductId) {
			const existingProduct = products.find(
				(p: Product) => p.id === editingProductId,
			);
			const updatedProduct: Product = {
				id: editingProductId,
				name: name.trim(),
				series: seriesList,
				createdAt: existingProduct?.createdAt || now,
				updatedAt: now,
			};
			dispatch(updateProduct(updatedProduct));
		} else {
			const newProduct: Product = {
				id: generateId(),
				name: name.trim(),
				series: seriesList,
				createdAt: now,
				updatedAt: now,
			};
			dispatch(addProduct(newProduct));
		}
		onClose();
	};

	return (
		<Dialog open={isOpen} onOpenChange={onClose}>
			<DialogContent className="w-full sm:max-w-[95vw] max-w-7xl h-[95vh] flex flex-col p-0 overflow-hidden bg-background">
				<DialogHeader className="px-6 py-4 bg-card border-b border-border shrink-0">
					<DialogTitle className="text-xl text-primary">
						{editingProductId
							? 'Edit Product Template'
							: 'Add New Product Template'}
					</DialogTitle>
					<DialogDescription>
						Define a generic product and its variant series with specific
						pricing and rich-text descriptions.
					</DialogDescription>
				</DialogHeader>

				<div className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
					{/* Product Generic Name */}
					<div className="space-y-2 bg-card p-4 rounded-lg border border-border shadow-sm">
						<Label htmlFor="productName" className="text-base font-semibold">
							Generic Product Name <span className="text-red-500">*</span>
						</Label>
						<Input
							id="productName"
							placeholder="e.g. Hanging Cabinet, Drawer Box, etc."
							value={name}
							onChange={e => setName(e.target.value)}
							className="max-w-md text-lg"
						/>
						<p className="text-xs text-muted-foreground">
							This acts as the parent category for the variants you define
							below.
						</p>
					</div>

					{/* Series Definitions */}
					<div className="space-y-4">
						<div className="flex justify-between items-center">
							<Label className="text-base font-semibold text-foreground">
								Product Series (Variants)
							</Label>
							<Button
								onClick={handleAddSeries}
								size="sm"
								className="flex items-center gap-1"
							>
								<Plus className="w-4 h-4" />
								Add Series
							</Button>
						</div>

						{seriesList.length === 0 ? (
							<div className="text-center p-8 bg-card border border-dashed border-border rounded-lg text-muted-foreground">
								No series defined yet. Click &quot;Add Series&quot; to create one.
							</div>
						) : (
							<div className="flex flex-wrap gap-6 items-start">
								{seriesList.map((series, index) => (
									<div
										key={series.id}
										className="bg-card p-5 rounded-lg border border-border shadow-sm relative group transition-all focus-within:ring-2 focus-within:ring-primary/30 flex-1 min-w-[500px]"
									>
										{/* Remove Button */}
										<Button
											variant="ghost"
											size="sm"
											onClick={() => handleRemoveSeries(series.id)}
											className="absolute top-2 right-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
											title="Remove Series"
										>
											<Trash2 className="w-4 h-4" />
										</Button>

										<div className="flex items-center gap-2 mb-4 pr-8">
											<div className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
												{index + 1}
											</div>
											<h4 className="font-semibold text-foreground">
												Series Configuration
											</h4>
										</div>

										<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
											{/* Name Input */}
											<div className="space-y-2">
												<Label>
													Series Name <span className="text-red-500">*</span>
												</Label>
												<select
													value={series.globalSeriesId}
													onChange={e =>
														handleGlobalSeriesChange(series.id, e.target.value)
													}
													className="flex h-10 w-full rounded-md border border-input bg-input text-foreground px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
												>
													<option value="">Select global series...</option>
													{getAvailableGlobalSeriesForProduct(
														seriesList,
														globalSeries,
														series.globalSeriesId,
													).map(item => (
														<option key={item.id} value={item.id}>
															{item.name}
														</option>
													))}
												</select>
											</div>

											{/* Price Input */}
											<div className="space-y-2">
												<Label>Price per Unit / Sqft (BDT)</Label>
												<Input
													type="number"
													placeholder="0.00"
													value={series.pricePerSqft || ''}
													onChange={e =>
														handleSeriesChange(
															series.id,
															'pricePerSqft',
															parseFloat(e.target.value) || 0,
														)
													}
												/>
											</div>

											{/* Rich Text Editor */}
											<div className="md:col-span-2 space-y-2">
												<Label>
													Description / Specifications (Printed on Quotation)
												</Label>
												<div className="bg-card rounded-md border border-border min-h-[120px]">
													<RichTextEditor
														value={series.description}
														onChange={(val: string) =>
															handleSeriesChange(series.id, 'description', val)
														}
														placeholder="Enter detailed specifications (materials, hardware, edging, etc.)..."
													/>
												</div>
											</div>

											{/* Note */}
											<div className="md:col-span-2 space-y-2">
												<Label>
													Note{' '}
													<span className="font-normal text-muted-foreground">(optional - printed on quotation)</span>
												</Label>
												<Input
													placeholder="e.g. Price increases by ৳100/sqft for glass shelf"
													value={series.note || ''}
													onChange={e =>
														handleSeriesChange(series.id, 'note', e.target.value)
													}
												/>
											</div>
										</div>
									</div>
								))}
							</div>
						)}
					</div>
				</div>

				<DialogFooter className="px-6 py-4 bg-card border-t border-border shrink-0">
					<Button variant="outline" onClick={onClose}>
						Cancel
					</Button>
					<Button
						onClick={handleSave}
					>
						{editingProductId ? 'Save Changes' : 'Create Product'}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
