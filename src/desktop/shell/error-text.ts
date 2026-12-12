export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

// Ends a message with a full stop, unless it already ends like a sentence.
export const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);
