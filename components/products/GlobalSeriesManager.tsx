'use client';

import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { QuotationRootState } from '@/store';
import {
	addGlobalSeries,
	updateGlobalSeries,
	deleteGlobalSeries,
	reorderGlobalSeries,
	GlobalSeries,
} from '@/store/slices/products';
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
	Plus,
	Pencil,
	Trash2,
	ChevronUp,
	ChevronDown,
	Check,
	X,
} from 'lucide-react';

const generateId = () =>
	Math.random().toString(36).substr(2, 9) + Date.now().toString(36);

interface Props {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

interface EditState {
	id: string;
	name: string;
}

export function GlobalSeriesManager({ open, onOpenChange }: Props) {
	const dispatch = useDispatch();
	const globalSeries = useSelector(
		(state: QuotationRootState): GlobalSeries[] => state.products.globalSeries as GlobalSeries[],
	);

	const sorted = [...globalSeries].sort((a, b) => a.sortOrder - b.sortOrder);

	const [editing, setEditing] = useState<EditState | null>(null);
	const [creating, setCreating] = useState(false);
	const [newName, setNewName] = useState('');
	const [error, setError] = useState('');

	const validateName = (name: string, excludeId?: string): string => {
		if (!name.trim()) return 'Name is required.';
		const duplicate = globalSeries.find(
			s =>
				s.name.trim().toLowerCase() === name.trim().toLowerCase() &&
				s.id !== excludeId,
		);
		if (duplicate) return 'A series with this name already exists.';
		return '';
	};

	const handleStartCreate = () => {
		setCreating(true);
		setNewName('');
		setError('');
		setEditing(null);
	};

	const handleConfirmCreate = () => {
		const err = validateName(newName);
		if (err) { setError(err); return; }
		dispatch(
			addGlobalSeries({
				id: generateId(),
				name: newName.trim(),
				sortOrder: 0, // slice auto-assigns max+1
				isActive: true,
			}),
		);
		setCreating(false);
		setNewName('');
		setError('');
	};

	const handleCancelCreate = () => {
		setCreating(false);
		setNewName('');
		setError('');
	};

	const handleStartEdit = (series: GlobalSeries) => {
		setEditing({ id: series.id, name: series.name });
		setError('');
		setCreating(false);
	};

	const handleConfirmEdit = (series: GlobalSeries) => {
		if (!editing) return;
		const err = validateName(editing.name, editing.id);
		if (err) { setError(err); return; }
		dispatch(updateGlobalSeries({ ...series, name: editing.name.trim() }));
		setEditing(null);
		setError('');
	};

	const handleCancelEdit = () => {
		setEditing(null);
		setError('');
	};

	const handleToggleActive = (series: GlobalSeries) => {
		dispatch(updateGlobalSeries({ ...series, isActive: !series.isActive }));
	};

	const handleDelete = (series: GlobalSeries) => {
		if (
			!window.confirm(
				`Delete "${series.name}"? All product series linked to it will also be removed.`,
			)
		)
			return;
		dispatch(deleteGlobalSeries(series.id));
	};

	const handleReorder = (id: string, direction: 'up' | 'down') => {
		dispatch(reorderGlobalSeries({ id, direction }));
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Manage Global Series</DialogTitle>
				</DialogHeader>

				<p className="text-sm text-muted-foreground -mt-2">
					Global series tiers (e.g. Premium, Economy) are shared across all
					products. Adding a new tier here makes it available when creating
					product series.
				</p>

				{/* Series list */}
				<div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
					{sorted.map((series, idx) => (
						<div
							key={series.id}
							className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
								series.isActive ? 'border-border bg-card' : 'border-dashed border-border bg-muted/30'
							}`}
						>
							{/* Reorder */}
							<div className="flex flex-col gap-0.5 shrink-0">
								<button
									onClick={() => handleReorder(series.id, 'up')}
									disabled={idx === 0}
									className="p-0.5 rounded text-muted-foreground hover:text-foreground disabled:opacity-20 disabled:cursor-not-allowed"
								>
									<ChevronUp className="w-3.5 h-3.5" />
								</button>
								<button
									onClick={() => handleReorder(series.id, 'down')}
									disabled={idx === sorted.length - 1}
									className="p-0.5 rounded text-muted-foreground hover:text-foreground disabled:opacity-20 disabled:cursor-not-allowed"
								>
									<ChevronDown className="w-3.5 h-3.5" />
								</button>
							</div>

							{/* Name / edit input */}
							<div className="flex-1 min-w-0">
								{editing?.id === series.id ? (
									<Input
										autoFocus
										value={editing.name}
										onChange={e =>
											setEditing(prev => prev ? { ...prev, name: e.target.value } : prev)
										}
										onKeyDown={e => {
											if (e.key === 'Enter') handleConfirmEdit(series);
											if (e.key === 'Escape') handleCancelEdit();
										}}
										className="h-7 text-sm"
									/>
								) : (
									<span
										className={`text-sm font-medium ${
											series.isActive ? 'text-foreground' : 'text-muted-foreground line-through'
										}`}
									>
										{series.name}
									</span>
								)}
							</div>

							{/* Active toggle */}
							{editing?.id !== series.id && (
								<Switch
									checked={series.isActive}
									onCheckedChange={() => handleToggleActive(series)}
									className="shrink-0"
								/>
							)}

							{/* Actions */}
							{editing?.id === series.id ? (
								<div className="flex gap-1 shrink-0">
									<Button
										size="icon"
										variant="ghost"
										className="h-7 w-7 text-green-600 hover:text-green-700 hover:bg-green-50"
										onClick={() => handleConfirmEdit(series)}
									>
										<Check className="w-3.5 h-3.5" />
									</Button>
									<Button
										size="icon"
										variant="ghost"
										className="h-7 w-7 text-muted-foreground"
										onClick={handleCancelEdit}
									>
										<X className="w-3.5 h-3.5" />
									</Button>
								</div>
							) : (
								<div className="flex gap-1 shrink-0">
									<Button
										size="icon"
										variant="ghost"
										className="h-7 w-7 text-muted-foreground hover:text-foreground"
										onClick={() => handleStartEdit(series)}
									>
										<Pencil className="w-3.5 h-3.5" />
									</Button>
									<Button
										size="icon"
										variant="ghost"
										className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
										onClick={() => handleDelete(series)}
									>
										<Trash2 className="w-3.5 h-3.5" />
									</Button>
								</div>
							)}
						</div>
					))}

					{/* Inline create row */}
					{creating && (
						<div className="flex items-center gap-3 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2.5">
							<div className="w-7 shrink-0" /> {/* spacer for reorder column */}
							<Input
								autoFocus
								placeholder="e.g. Super Saver"
								value={newName}
								onChange={e => { setNewName(e.target.value); setError(''); }}
								onKeyDown={e => {
									if (e.key === 'Enter') handleConfirmCreate();
									if (e.key === 'Escape') handleCancelCreate();
								}}
								className="h-7 text-sm flex-1"
							/>
							<div className="flex gap-1 shrink-0">
								<Button
									size="icon"
									variant="ghost"
									className="h-7 w-7 text-green-600 hover:text-green-700 hover:bg-green-50"
									onClick={handleConfirmCreate}
								>
									<Check className="w-3.5 h-3.5" />
								</Button>
								<Button
									size="icon"
									variant="ghost"
									className="h-7 w-7 text-muted-foreground"
									onClick={handleCancelCreate}
								>
									<X className="w-3.5 h-3.5" />
								</Button>
							</div>
						</div>
					)}
				</div>

				{/* Validation error */}
				{error && (
					<p className="text-xs text-destructive -mt-1">{error}</p>
				)}

				{/* Footer */}
				<div className="flex justify-between items-center pt-1 border-t border-border">
					<div className="flex items-center gap-2 text-xs text-muted-foreground">
						<Label className="text-xs text-muted-foreground">
							{sorted.length} series · {sorted.filter(s => s.isActive).length} active
						</Label>
					</div>
					<Button
						size="sm"
						onClick={handleStartCreate}
						disabled={creating}
					>
						<Plus className="w-4 h-4 mr-1" />
						New Series
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
