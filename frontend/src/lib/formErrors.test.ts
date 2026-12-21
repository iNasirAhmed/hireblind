import { describe, expect, it } from 'vitest';
import { validateForm } from './formErrors';

function form(html: string): HTMLFormElement {
  const element = document.createElement('form');
  element.innerHTML = html;
  document.body.append(element);
  return element;
}

describe('validateForm', () => {
  it('names the field in the message for a missing value', () => {
    const { errors, first } = validateForm(form('<label for="company">Company name<span>*</span></label><input id="company" required />'));
    expect(errors.company).toBe('Company name is required.');
    expect(first?.id).toBe('company');
  });

  it('explains what a valid email or link looks like', () => {
    const { errors } = validateForm(form(
      '<label for="email">Email</label><input id="email" type="email" value="not-an-email" />' +
      '<label for="site">Website</label><input id="site" type="url" value="example" />',
    ));
    expect(errors.email).toContain('name@company.com');
    expect(errors.site).toContain('https://');
  });

  it('does not repeat a long question back as "is required"', () => {
    const { errors } = validateForm(form('<label for="q1">Why are you interested in this role?</label><textarea id="q1" required></textarea>'));
    expect(errors.q1).toBe('An answer is required.');
  });

  it('asks for a choice in an empty required dropdown', () => {
    const { errors } = validateForm(form('<button id="size" data-select data-required="true" data-empty="true"></button>'));
    expect(errors.size).toBe('Choose an option.');
  });

  it('reports nothing for a valid form, and ignores disabled fields', () => {
    const { errors, first } = validateForm(form('<input id="a" required value="x" /><input id="b" required disabled />'));
    expect(errors).toEqual({});
    expect(first).toBeUndefined();
  });
});
