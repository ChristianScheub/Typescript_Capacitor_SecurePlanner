import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import CodeToTextParser from './codeToTextParser';

describe('CodeToTextParser Component', () => {

    it('should handle string without HTML tags correctly', () => {
        const code: string = 'This is a test string without HTML tags.';
        render(<CodeToTextParser code={code} />);
        expect(screen.getByText(/This is a test string without HTML tags./i)).toBeInTheDocument();
    });

    it('should render plain text correctly', () => {
        const code: string = 'Hello world!';
        render(<CodeToTextParser code={code} />);
        expect(screen.getByText('Hello world!')).toBeInTheDocument();
    });

    it('should render bold text correctly', () => {
        const code: string = 'Hello, <strong>world</strong>!';
        render(<CodeToTextParser code={code} />);
        expect(screen.getByText(/Hello,/i)).toBeInTheDocument();
        expect(screen.getByText(/world/i)).toBeInTheDocument();
        expect(screen.getByText(/world/i).tagName).toBe('STRONG');
    });

    it('should handle string with multiple bold tags correctly', () => {
        const code: string = 'This is a <strong>test</strong> string with <strong>multiple</strong> bold tags.';
        render(<CodeToTextParser code={code} />);
        expect(screen.getByText("This is a")).toBeInTheDocument();
        expect(screen.getByText("test")).toBeInTheDocument();
        expect(screen.getByText("test").tagName).toBe('STRONG');
        expect(screen.getByText("string with")).toBeInTheDocument();
        expect(screen.getByText("multiple")).toBeInTheDocument();
        expect(screen.getByText("multiple").tagName).toBe('STRONG');
        expect(screen.getByText("bold tags.")).toBeInTheDocument();
    });
    
    it('should render multiple lines correctly', () => {
        const code: string = 'Hello, <strong>world</strong>!<br /> React!';
        render(<CodeToTextParser code={code} />);
        expect(screen.getByText("Hello,")).toBeInTheDocument();
        expect(screen.getByText("world")).toBeInTheDocument();
        expect(screen.getByText("world").tagName).toBe('STRONG');
        expect(screen.getByText("!")).toBeInTheDocument();
        expect(screen.getByText("React!")).toBeInTheDocument();
    });

    it('should handle text before bold tag correctly', () => {
        const code: string = 'Text before bold <strong>bold text</strong>';
        render(<CodeToTextParser code={code} />);
        expect(screen.getByText('Text before bold')).toBeInTheDocument();
        const boldText = screen.getByText('bold text');
        expect(boldText).toBeInTheDocument();
        expect(boldText.tagName).toBe('STRONG');
    });

    it('should handle absence of text before bold tag correctly', () => {
        const code: string = '<strong>bold text</strong>';
        render(<CodeToTextParser code={code} />);
        const boldText = screen.getByText('bold text');
        expect(boldText).toBeInTheDocument();
        expect(boldText.tagName).toBe('STRONG');
        expect(screen.queryByText('Text before bold')).toBeNull();
    });
});
