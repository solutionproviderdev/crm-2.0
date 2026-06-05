'use client';

import {
	createContext,
	type ReactNode,
	useContext,
	useMemo,
	useState,
} from 'react';

export type ProductCatalogLoadStatus = 'loading' | 'ready' | 'error';

interface ProductCatalogLoadStateValue {
	status: ProductCatalogLoadStatus;
	isInitialLoading: boolean;
	setStatus: (status: ProductCatalogLoadStatus) => void;
}

const ProductCatalogLoadStateContext =
	createContext<ProductCatalogLoadStateValue | null>(null);

interface ProductCatalogLoadStateProviderProps {
	children: ReactNode;
	initialStatus?: ProductCatalogLoadStatus;
}

export function ProductCatalogLoadStateProvider({
	children,
	initialStatus = 'loading',
}: ProductCatalogLoadStateProviderProps) {
	const [status, setStatus] = useState<ProductCatalogLoadStatus>(initialStatus);

	const value = useMemo<ProductCatalogLoadStateValue>(
		() => ({
			status,
			isInitialLoading: status === 'loading',
			setStatus,
		}),
		[status]
	);

	return (
		<ProductCatalogLoadStateContext.Provider value={value}>
			{children}
		</ProductCatalogLoadStateContext.Provider>
	);
}

export function useProductCatalogLoadState() {
	const context = useContext(ProductCatalogLoadStateContext);

	if (!context) {
		return {
			status: 'ready' as const,
			isInitialLoading: false,
			setStatus: () => undefined,
		};
	}

	return context;
}
