"""Размеры кадров сайта соответствуют scripts/build_yatta_media.py."""
from django import template

register = template.Library()


def sources(name, size):
    if name.startswith('journal/'):
        return 'issue-' + name.split('/')[1] + '-756', name
    if size == 'thumb':
        return name + '-408', 'thumb/' + name
    suffix = '-624' if size == 'small' else '-1152'
    return name + suffix, 'fast/' + name + suffix


@register.inclusion_tag('partials/picture.html')
def picture(name, alt='', size='auto', css='shot', loading='lazy', image_id=''):
    avif, webp = sources(name, size)
    return {
        'name': name, 'alt': alt, 'css': css, 'loading': loading, 'image_id': image_id,
        'avif': avif, 'webp': webp, 'responsive': size == 'auto' and not name.startswith('journal/'),
    }


@register.inclusion_tag('partials/cover_vars.html')
def cover_vars(name):
    large, fallback = sources(name, 'auto')
    small, mobile = sources(name, 'small')
    return dict(large=large, fallback=fallback, small=small, mobile=mobile)
