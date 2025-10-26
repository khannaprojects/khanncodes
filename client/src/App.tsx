import { useMemo } from 'react';

const App = () => {
  const greeting = useMemo(() => 'Welcome to the client workspace!', []);

  return (
    <main
      style={{
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        background: '#0f172a',
        color: '#f8fafc',
        textAlign: 'center',
      }}
    >
      <section>
        <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>{greeting}</h1>
        <p>
          Edit <code>src/App.tsx</code> and save to see changes. The dev server is powered by Vite and
          configured for npm workspaces.
        </p>
      </section>
    </main>
  );
};

export default App;
