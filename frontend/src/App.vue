<template>
  <div class="app-shell">
    <aside class="sidebar">
      <RouterLink class="brand" to="/">
        <span class="brand-mark">E</span>
        <span><strong>Evalboard</strong><small>Agent quality lab</small></span>
      </RouterLink>
      <p class="nav-label">WORKSPACE</p>
      <nav class="primary-nav" aria-label="Main navigation">
        <RouterLink to="/" exact-active-class="active"><span>▦</span> Experiments</RouterLink>
        <RouterLink to="/tasks" active-class="active"><span>◇</span> Task suite</RouterLink>
        <RouterLink to="/configs" active-class="active"><span>⚙</span> Configurations</RouterLink>
      </nav>
      <div class="sidebar-footer">
        <span class="status-dot"></span>
        <span><strong>Local workspace</strong><small>Records stored locally</small></span>
      </div>
    </aside>
    <div class="main-shell">
      <header class="topbar">
        <span class="eyebrow">AGENT EVALUATION PLATFORM</span>
        <span class="local-badge"><span class="status-dot"></span> Local environment</span>
      </header>
      <RouterView />
    </div>
  </div>
</template>