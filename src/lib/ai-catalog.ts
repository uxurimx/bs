// src/lib/ai-catalog.ts
// Servicios de catalogación automática con IA

interface BookData {
    isbn?: string;
    title: string;
    author?: string;
    publisher?: string;
    publishYear?: number;
    genre?: string;
    pages?: number;
    description?: string;
    imageUrl?: string;
    language?: string;
}

interface CatalogResult {
    success: boolean;
    data?: BookData;
    confidence: number;
    source: 'google_books' | 'openlibrary' | 'manual';
    error?: string;
}

// ==========================================
// GOOGLE BOOKS API
// ==========================================

export async function catalogBookByISBN(isbn: string): Promise<CatalogResult> {
    try {
        const cleanISBN = isbn.replace(/[-\s]/g, '');

        const response = await fetch(
            `https://www.googleapis.com/books/v1/volumes?q=isbn:${cleanISBN}`,
            { next: { revalidate: 86400 } } // Cache por 24 horas
        );

        if (!response.ok) {
            throw new Error('Google Books API error');
        }

        const data = await response.json();

        if (!data.items || data.items.length === 0) {
            // Fallback a OpenLibrary
            return await catalogBookByISBNOpenLibrary(cleanISBN);
        }

        const book = data.items[0].volumeInfo;

        return {
            success: true,
            confidence: 98,
            source: 'google_books',
            data: {
                isbn: cleanISBN,
                title: book.title || 'Sin título',
                author: book.authors?.join(', '),
                publisher: book.publisher,
                publishYear: book.publishedDate ? parseInt(book.publishedDate.substring(0, 4)) : undefined,
                genre: book.categories?.join(', '),
                pages: book.pageCount,
                description: book.description,
                imageUrl: book.imageLinks?.thumbnail?.replace('http:', 'https:'),
                language: book.language || 'es',
            },
        };
    } catch (error) {
        console.error('Error cataloging with Google Books:', error);
        return await catalogBookByISBNOpenLibrary(isbn);
    }
}

// ==========================================
// OPENLIBRARY API (Fallback)
// ==========================================

async function catalogBookByISBNOpenLibrary(isbn: string): Promise<CatalogResult> {
    try {
        const cleanISBN = isbn.replace(/[-\s]/g, '');

        const response = await fetch(
            `https://openlibrary.org/api/books?bibkeys=ISBN:${cleanISBN}&format=json&jscmd=data`,
            { next: { revalidate: 86400 } }
        );

        if (!response.ok) {
            throw new Error('OpenLibrary API error');
        }

        const data = await response.json();
        const bookKey = `ISBN:${cleanISBN}`;
        const book = data[bookKey];

        if (!book) {
            return {
                success: false,
                confidence: 0,
                source: 'manual',
                error: 'Libro no encontrado en ninguna base de datos',
            };
        }

        return {
            success: true,
            confidence: 85,
            source: 'openlibrary',
            data: {
                isbn: cleanISBN,
                title: book.title || 'Sin título',
                author: book.authors?.map((a: any) => a.name).join(', '),
                publisher: book.publishers?.map((p: any) => p.name).join(', '),
                publishYear: book.publish_date ? parseInt(book.publish_date) : undefined,
                pages: book.number_of_pages,
                description: book.notes || book.subtitle,
                imageUrl: book.cover?.large || book.cover?.medium,
                language: 'es',
            },
        };
    } catch (error) {
        console.error('Error cataloging with OpenLibrary:', error);
        return {
            success: false,
            confidence: 0,
            source: 'manual',
            error: 'Error al buscar el libro. Por favor ingresa los datos manualmente.',
        };
    }
}

// ==========================================
// BÚSQUEDA POR TÍTULO (para libros sin ISBN)
// ==========================================

export async function searchBookByTitle(title: string): Promise<CatalogResult[]> {
    try {
        const response = await fetch(
            `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(title)}&maxResults=5`,
            { next: { revalidate: 3600 } }
        );

        if (!response.ok) {
            throw new Error('Google Books API error');
        }

        const data = await response.json();

        if (!data.items || data.items.length === 0) {
            return [];
        }

        return data.items.map((item: any) => {
            const book = item.volumeInfo;
            const isbn = book.industryIdentifiers?.find((id: any) =>
                id.type === 'ISBN_13' || id.type === 'ISBN_10'
            )?.identifier;

            return {
                success: true,
                confidence: 75,
                source: 'google_books' as const,
                data: {
                    isbn,
                    title: book.title,
                    author: book.authors?.join(', '),
                    publisher: book.publisher,
                    publishYear: book.publishedDate ? parseInt(book.publishedDate.substring(0, 4)) : undefined,
                    genre: book.categories?.join(', '),
                    pages: book.pageCount,
                    description: book.description,
                    imageUrl: book.imageLinks?.thumbnail?.replace('http:', 'https:'),
                    language: book.language || 'es',
                },
            };
        });
    } catch (error) {
        console.error('Error searching books:', error);
        return [];
    }
}

// ==========================================
// SUGERENCIAS DE PRECIOS
// ==========================================

interface PriceSuggestion {
    suggestedPrice: number; // en centavos
    margin: number; // porcentaje
    reasoning: string;
}

export function suggestBookPrice(costPrice: number, bookData?: BookData): PriceSuggestion {
    // Margen base para libros: 40%
    let margin = 40;

    // Ajustes según características del libro
    if (bookData) {
        // Libros nuevos (últimos 2 años) -> +5% margen
        const currentYear = new Date().getFullYear();
        if (bookData.publishYear && currentYear - bookData.publishYear <= 2) {
            margin += 5;
        }

        // Libros de más de 500 páginas -> +3% margen
        if (bookData.pages && bookData.pages > 500) {
            margin += 3;
        }

        // Géneros premium (técnicos, académicos) -> +10% margen
        const premiumGenres = ['Computer', 'Science', 'Medical', 'Law', 'Business'];
        if (bookData.genre && premiumGenres.some(g => bookData.genre?.includes(g))) {
            margin += 10;
        }
    }

    const suggestedPrice = Math.round(costPrice * (1 + margin / 100));

    return {
        suggestedPrice,
        margin,
        reasoning: `Margen del ${margin}% aplicado basado en características del libro`,
    };
}

export function suggestCoffeePrice(costPrice: number, size: 'small' | 'medium' | 'large'): PriceSuggestion {
    // Margen para café: 60-70%
    const margins = {
        small: 60,
        medium: 65,
        large: 70,
    };

    const margin = margins[size];
    const suggestedPrice = Math.round(costPrice * (1 + margin / 100));

    return {
        suggestedPrice,
        margin,
        reasoning: `Margen del ${margin}% para bebida tamaño ${size}`,
    };
}

export function suggestFoodPrice(costPrice: number, preparationTime: number): PriceSuggestion {
    // Margen base: 65%
    let margin = 65;

    // Ajuste por tiempo de preparación
    if (preparationTime > 15) {
        margin += 10; // Productos que toman más tiempo -> mayor margen
    }

    const suggestedPrice = Math.round(costPrice * (1 + margin / 100));

    return {
        suggestedPrice,
        margin,
        reasoning: `Margen del ${margin}% considerando tiempo de preparación de ${preparationTime} minutos`,
    };
}

// ==========================================
// GENERACIÓN DE SKU AUTOMÁTICO
// ==========================================

export function generateSKU(type: string, name: string, existingCount: number): string {
    const typePrefix = {
        book: 'LIB',
        coffee: 'CAF',
        food: 'ALI',
        supply: 'INS',
        other: 'OTR',
    }[type] || 'PRD';

    const namePart = name
        .substring(0, 3)
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');

    const numberPart = String(existingCount + 1).padStart(4, '0');

    return `${typePrefix}-${namePart}-${numberPart}`;
}

// ==========================================
// VALIDACIÓN DE ISBN
// ==========================================

export function validateISBN(isbn: string): boolean {
    const cleanISBN = isbn.replace(/[-\s]/g, '');

    // ISBN-10
    if (cleanISBN.length === 10) {
        let sum = 0;
        for (let i = 0; i < 9; i++) {
            sum += parseInt(cleanISBN[i]) * (10 - i);
        }
        const checkDigit = cleanISBN[9] === 'X' ? 10 : parseInt(cleanISBN[9]);
        return (sum + checkDigit) % 11 === 0;
    }

    // ISBN-13
    if (cleanISBN.length === 13) {
        let sum = 0;
        for (let i = 0; i < 12; i++) {
            sum += parseInt(cleanISBN[i]) * (i % 2 === 0 ? 1 : 3);
        }
        const checkDigit = (10 - (sum % 10)) % 10;
        return checkDigit === parseInt(cleanISBN[12]);
    }

    return false;
}

// ==========================================
// EXTRACCIÓN DE DATOS DE IMAGEN (OCR)
// ==========================================

export async function extractTextFromImage(imageUrl: string): Promise<string> {
    // TODO: Integrar con servicio OCR (Tesseract.js o Google Vision API)
    // Por ahora retornamos placeholder
    console.log('OCR not implemented yet for:', imageUrl);
    return '';
}
