'use client';

import React from 'react';
import { Product } from '@/store/slices/products';
import {
	Card,
	CardHeader,
	CardTitle,
	CardContent,
	CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Edit2, Eye, Trash2 } from 'lucide-react';

interface ProductCardProps {
	product: Product;
	onEdit: () => void;
	onDelete: () => void;
	onView: () => void;
	isSelected?: boolean;
}

export default function ProductCard({
	product,
	onEdit,
	onDelete,
	onView,
	isSelected = false,
}: ProductCardProps) {
	return (
		<Card
			className={`flex flex-col h-full transition-colors ${
				isSelected ? 'border-primary' : ''
			}`}
		>
			<CardHeader className="pb-3 border-b border-border bg-muted/20">
				<div className="flex justify-between items-start">
					<CardTitle
						className="text-lg font-bold pr-2 text-primary break-words"
						title={product.name}
					>
						{product.name}
					</CardTitle>
					<div className="flex items-center gap-1 shrink-0">
						<Button
							variant={isSelected ? 'secondary' : 'ghost'}
							size="icon"
							className="h-8 w-8"
							onClick={onView}
							aria-label={`View ${product.name}`}
							title="View details"
						>
							<Eye className="h-4 w-4" />
						</Button>
						<Button
							variant="ghost"
							size="icon"
							className="h-8 w-8"
							onClick={onEdit}
							aria-label={`Edit ${product.name}`}
							title="Edit product"
						>
							<Edit2 className="h-4 w-4" />
						</Button>
						<Button
							variant="ghost"
							size="icon"
							className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
							onClick={onDelete}
							aria-label={`Delete ${product.name}`}
							title="Delete product"
						>
							<Trash2 className="h-4 w-4" />
						</Button>
					</div>
				</div>
				<div className="text-xs text-muted-foreground font-medium tracking-wide uppercase mt-1">
					{product.series.length} defined series
				</div>
			</CardHeader>

			<CardContent className="flex-1 bg-card p-0">
				{product.series.length > 0 ? (
					<div className="divide-y divide-border">
						{product.series.map(s => (
							<div
								key={s.id}
								className="p-3 hover:bg-muted/40 transition-colors"
							>
								<div className="flex justify-between items-center gap-2 font-semibold">
									<span className="text-sm text-foreground break-words">
										{s.name}
									</span>
									<span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded-md shrink-0 font-bold font-mono">
										BDT {s.pricePerSqft.toLocaleString()}
									</span>
								</div>
							</div>
						))}
					</div>
				) : (
					<div className="h-full flex items-center justify-center p-4">
						<span className="text-sm text-muted-foreground italic">
							No series added yet.
						</span>
					</div>
				)}
			</CardContent>

			<CardFooter className="text-xs text-muted-foreground py-2 border-t border-border bg-muted/20 flex justify-between gap-2">
				<span>{new Date(product.updatedAt).toLocaleDateString()}</span>
				<Button
					variant="link"
					size="sm"
					className="h-8 px-0"
					onClick={onView}
				>
					View
				</Button>
			</CardFooter>
		</Card>
	);
}
