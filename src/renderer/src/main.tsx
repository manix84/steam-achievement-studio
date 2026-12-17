import { createRoot } from 'react-dom/client';
import { Studio } from './Studio.js';

const root = document.getElementById('root');
if (root) createRoot(root).render(<Studio />);
