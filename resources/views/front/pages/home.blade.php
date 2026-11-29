@extends('front.layout.app')

@section('title', 'Java Sunrise – Java Travel Guide, Hotels & Trip Planner')
@section('meta_description', 'Plan your trip to Java, Indonesia: travel guides to Borobudur, Bromo, Yogyakarta and more, hotels near every sight with live prices, and a free day-by-day trip planner.')

@push('structured_data')
    {{ json_ld([
        '@type' => 'WebSite',
        'name' => 'Java Sunrise',
        'alternateName' => 'JavaSunrise.com',
        'url' => route('home'),
        'inLanguage' => 'en',
    ]) }}
    {{ json_ld([
        '@type' => 'Organization',
        'name' => 'Java Sunrise',
        'url' => route('home'),
        'logo' => asset('images/logo-lg.png'),
        'sameAs' => array_values(array_filter(config('site.social'))),
    ]) }}
@endpush

@section('hero')
@include('front.pages.sections.javaHero')
@endsection

@push('scripts')
    @vite('resources/js/java-hero/main.js')
@endpush

@section('content')

<!-- Stats Section -->
@include('front.pages.sections.statistics')

<!-- Featured Destinations -->
@include('front.pages.sections.features')

<!-- Trip Planner -->
@include('front.pages.sections.tripPlannerBanner')

<!-- Latest Articles - Magazine Style -->
@include('front.pages.sections.lastArticles')

@endsection