// frontend_B/src/components/StatsCharts/StatsCharts.tsx
import React from 'react';
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
} from 'chart.js';
import { Pie, Bar } from 'react-chartjs-2';
import './StatsCharts.css';

// Register Chart.js components
ChartJS.register(
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
  Title
);

interface UserStats {
  gamesWon: number;
  gamesLost: number;
  totalGames: number;
  winRate: number;
  tournamentsWon: number;
  totalScore: number;
}

interface StatsChartsProps {
  stats: UserStats;
}

const StatsCharts: React.FC<StatsChartsProps> = ({ stats }) => {
  // Calculate K/D ratio (using wins/losses as K/D)
  const kdRatio = stats.gamesLost > 0
    ? (stats.gamesWon / stats.gamesLost).toFixed(2)
    : stats.gamesWon.toFixed(2);

  // Pie chart data for Win/Loss ratio
  const pieData = {
    labels: ['Victoires', 'Défaites'],
    datasets: [
      {
        label: 'Parties',
        data: [stats.gamesWon, stats.gamesLost],
        backgroundColor: [
          'rgba(52, 211, 153, 0.8)', // Green for wins
          'rgba(248, 113, 113, 0.8)', // Red for losses
        ],
        borderColor: [
          'rgba(52, 211, 153, 1)',
          'rgba(248, 113, 113, 1)',
        ],
        borderWidth: 2,
      },
    ],
  };

  const pieOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom' as const,
        labels: {
          color: '#e5e7eb',
          font: {
            size: 12,
            family: "'Inter', sans-serif",
          },
          padding: 15,
        },
      },
      tooltip: {
        backgroundColor: 'rgba(17, 24, 39, 0.95)',
        titleColor: '#e5e7eb',
        bodyColor: '#e5e7eb',
        borderColor: 'rgba(59, 130, 246, 0.5)',
        borderWidth: 1,
        padding: 12,
        displayColors: true,
        callbacks: {
          label: function(context: any) {
            const label = context.label || '';
            const value = context.parsed || 0;
            const total = context.dataset.data.reduce((a: number, b: number) => a + b, 0);
            const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : '0.0';
            return `${label}: ${value} (${percentage}%)`;
          }
        }
      },
    },
  };

  // Bar chart data for various stats
  const barData = {
    labels: ['Victoires', 'Défaites', 'Tournois', 'K/D Ratio'],
    datasets: [
      {
        label: 'Statistiques',
        data: [
          stats.gamesWon,
          stats.gamesLost,
          stats.tournamentsWon,
          parseFloat(kdRatio)
        ],
        backgroundColor: [
          'rgba(52, 211, 153, 0.8)',
          'rgba(248, 113, 113, 0.8)',
          'rgba(251, 191, 36, 0.8)',
          'rgba(59, 130, 246, 0.8)',
        ],
        borderColor: [
          'rgba(52, 211, 153, 1)',
          'rgba(248, 113, 113, 1)',
          'rgba(251, 191, 36, 1)',
          'rgba(59, 130, 246, 1)',
        ],
        borderWidth: 2,
        borderRadius: 8,
      },
    ],
  };

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        backgroundColor: 'rgba(17, 24, 39, 0.95)',
        titleColor: '#e5e7eb',
        bodyColor: '#e5e7eb',
        borderColor: 'rgba(59, 130, 246, 0.5)',
        borderWidth: 1,
        padding: 12,
        displayColors: false,
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: {
          color: 'rgba(75, 85, 99, 0.3)',
        },
        ticks: {
          color: '#9ca3af',
          font: {
            size: 11,
          },
        },
      },
      x: {
        grid: {
          display: false,
        },
        ticks: {
          color: '#9ca3af',
          font: {
            size: 11,
          },
        },
      },
    },
  };

  // If no games played, show a message
  if (stats.totalGames === 0) {
    return (
      <div className="stats-charts-empty">
        <svg className="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
        <p>Aucune donnée à afficher</p>
        <p className="empty-subtitle">Jouez des parties pour voir vos graphiques !</p>
      </div>
    );
  }

  return (
    <div className="stats-charts-container">
      <div className="chart-section">
        <div className="chart-header">
          <svg className="chart-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
          </svg>
          <h3 className="chart-title">Ratio Victoires/Défaites</h3>
        </div>
        <div className="chart-wrapper chart-pie">
          <Pie data={pieData} options={pieOptions} />
        </div>
        <div className="chart-stats">
          <div className="stat-highlight">
            <span className="stat-label">Taux de victoire</span>
            <span className="stat-value">{stats.winRate.toFixed(1)}%</span>
          </div>
          <div className="stat-highlight">
            <span className="stat-label">K/D Ratio</span>
            <span className="stat-value">{kdRatio}</span>
          </div>
        </div>
      </div>

      <div className="chart-section">
        <div className="chart-header">
          <svg className="chart-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <h3 className="chart-title">Statistiques détaillées</h3>
        </div>
        <div className="chart-wrapper chart-bar">
          <Bar data={barData} options={barOptions} />
        </div>
        <div className="chart-legend">
          <div className="legend-item">
            <span className="legend-color" style={{ backgroundColor: 'rgba(52, 211, 153, 0.8)' }}></span>
            <span className="legend-text">Victoires: {stats.gamesWon}</span>
          </div>
          <div className="legend-item">
            <span className="legend-color" style={{ backgroundColor: 'rgba(248, 113, 113, 0.8)' }}></span>
            <span className="legend-text">Défaites: {stats.gamesLost}</span>
          </div>
          <div className="legend-item">
            <span className="legend-color" style={{ backgroundColor: 'rgba(251, 191, 36, 0.8)' }}></span>
            <span className="legend-text">Tournois: {stats.tournamentsWon}</span>
          </div>
          <div className="legend-item">
            <span className="legend-color" style={{ backgroundColor: 'rgba(59, 130, 246, 0.8)' }}></span>
            <span className="legend-text">K/D: {kdRatio}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StatsCharts;
