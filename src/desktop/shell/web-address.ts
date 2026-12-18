// The address as a URL when it is one of the web; null for anything else, such as a file or a script.
export function webAddress(text: string): URL | null {
    try {
        const url = new URL(text);
        return url.protocol === "http:" || url.protocol === "https:" ? url : null;
    } catch {
        return null;
    }
}

export const isWebAddress = (text: string): boolean => webAddress(text) !== null;
