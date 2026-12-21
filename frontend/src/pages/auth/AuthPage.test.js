import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import AuthPage from './AuthPage';

const mockNavigate = jest.fn();
let mockPath = '/login';
let mockState = null;

jest.mock('axios');

jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ pathname: mockPath, state: mockState }),
}), { virtual: true });

function renderAuth(path = '/login') {
  mockPath = path;
  return render(<AuthPage />);
}

describe('AuthPage', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockPath = '/login';
    mockState = null;
  });

  test('shows the PoseFit brand and login form by default', () => {
    renderAuth();

    expect(screen.getByRole('img', { name: 'PoseFit', exact: true })).toHaveAttribute('src', 'posefit-reversed.svg');
    const mobileBrand = screen.getByRole('button', { name: 'Go to PoseFit login' });
    expect(mobileBrand.querySelector('img')).toHaveAttribute('src', 'posefit-horizontal.svg');
    expect(screen.getByRole('heading', { name: 'Log in to PoseFit' })).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  });

  test('switches to signup and updates the form content', async () => {
    const page = renderAuth();

    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));
    expect(mockNavigate).toHaveBeenCalledWith('/register', {});

    mockPath = '/register';
    page.rerender(<AuthPage />);
    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.getByLabelText('First name')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm password')).toBeInTheDocument();
  });

  test('allows the login password to be shown and hidden', () => {
    renderAuth();
    const password = screen.getByLabelText('Password');

    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  test.each(['returning-user', 'different-user'])('recovers an expired sign-in as %s', async (username) => {
    const to = { pathname: '/history/exercise/squat', search: '?page=2', hash: '#recent' };
    const state = { history: { tab: 'exercise', exercisePage: 2 } };
    mockState = { reauth: { username: 'returning-user', to, state } };
    axios.get.mockResolvedValue({ data: { csrf_token: 'test-token' } });
    axios.post.mockResolvedValue({ data: { user: { username } } });
    renderAuth();

    expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired');
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: username } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } });
    fireEvent.submit(screen.getByLabelText('Username').form);

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(...(username === 'returning-user'
      ? [to, { replace: true, state }]
      : ['/dashboard', { replace: true }])));
  });
});
